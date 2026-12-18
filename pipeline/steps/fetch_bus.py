"""서울·경기 버스 정류소 수집. 기본은 캐시 재현, --refresh는 전체 갱신."""
import json, re, sys, time, zipfile
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import datetime
from pathlib import Path
import requests
from pyproj import Geod

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import CACHE, VENUES, KST, load_env, mask, now_iso

RAW = CACHE / "bus_raw"
URL = "https://data.seoul.go.kr/dataList/OA-{}/A/1/datasetView.do"
GG = "https://www.gbis.go.kr/service/adm/banner/download.action?cmd=download&fName="
DATA = {21233: ("masterRouteNode", "노선 정류장마스터"), 21230: ("tbisMasterRoute", "노선마스터"),
        21231: ("tbisMasterStation", "정류장마스터")}
GEO = Geod(ellps="WGS84")


def fetch(session, url, service=None):
    for attempt in range(3):
        try:
            r = session.get(url, timeout=90, allow_redirects=False)
            r.raise_for_status()
            if service:
                r.json()[service]["row"]
            if any(v.encode() in r.content for k, v in env.items() if k.endswith("_KEY") and v):
                raise ValueError("응답에 키 포함")
            return r.content
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2)


def collect():
    RAW.mkdir(parents=True, exist_ok=True)
    meta = RAW / "meta.json"
    if meta.exists() and "--refresh" not in sys.argv:
        return json.loads(meta.read_bytes())
    meta.unlink(missing_ok=True)
    info = dict(start=now_iso(), dates={})
    with requests.Session() as s:
        for oid, (name, _) in DATA.items():
            page = fetch(s, URL.format(oid)).decode()
            info["dates"][name] = re.search(r"데이터 갱신일.{0,250}?(\d{4}\.\d\d\.\d\d)", page, re.S)[1]
            total = start = 1
            while start <= total:
                url = f"http://openapi.seoul.go.kr:8088/{env['SEOUL_API_KEY']}/json/{name}/{start}/{start+999}/"
                raw = fetch(s, url, name)
                item = json.loads(raw)[name]
                n = item["list_total_count"]
                if (start > 1 and total != n) or len(item["row"]) != min(1000, n-start+1):
                    raise ValueError("페이지 행 수 불일치")
                (RAW / f"{name}-{start}.json").write_bytes(raw)
                total, start = n, start + 1000
            info[name] = total
            print(name, total, flush=True)
        for kind in ("Station", "RouteStation"):
            p = RAW / f"GGD_{kind}Info_M.xlsx"
            p.write_bytes(fetch(s, GG + p.name))
            with zipfile.ZipFile(p) as z:
                created = ET.fromstring(z.read("docProps/core.xml")).findtext("{*}created")
                info["dates"][kind] = datetime.fromisoformat(created).astimezone(KST).date().isoformat()
    info["fetchedAt"] = now_iso()
    meta.write_text(json.dumps(info))
    return info


def rows(info, name):
    for start in range(1, info[name]+1, 1000):
        yield from json.loads((RAW / f"{name}-{start}.json").read_bytes())[name]["row"]


def sheet(kind):
    with zipfile.ZipFile(RAW / f"GGD_{kind}Info_M.xlsx") as z:
        strings = [i.findtext("{*}t") for i in ET.fromstring(z.read("xl/sharedStrings.xml"))]
        for file in sorted(n for n in z.namelist() if re.fullmatch(r"xl/worksheets/sheet\d+.xml", n)):
            for _, row in ET.iterparse(z.open(file)):
                if row.tag.endswith("}row"):
                    if row.get("r") != "1":
                        yield [strings[int(c.findtext("{*}v"))] if c.get("t") == "s" else "" for c in row]
                    row.clear()
            if kind == "Station":  # 두 번째 시트는 좌표계 설명
                break


def build(info):
    stations = list(rows(info, "tbisMasterStation"))
    virtual = {s["CRTR_ID"] for s in stations if s["CRTR_TYPE"] in ("가상정류장", "선착장")}
    stops = {s["CRTR_ID"]: dict(name=s["CRTR_NM"], ars=s["CRTR_NO"], lat=s["LAT"], lng=s["LOT"])
             for s in stations if s["CRTR_ID"] not in virtual}
    for _, name, *_, x, y, sid, ars in sheet("Station"):
        if sid in virtual or not (x and y):
            continue
        stops.setdefault(sid, dict(name=name, ars=ars, lat=float(y), lng=float(x)))
    routes = {r["RTE_ID"]: (r["RTE_NM"], r["RTE_TYPE"]) for r in rows(info, "tbisMasterRoute")}
    links, local = defaultdict(list), defaultdict(set)
    for row in rows(info, "masterRouteNode"):
        links[row["RTE_ID"]].append((int(row["CRTR_SEQ"]), row["CRTR_ID"]))
    gg = defaultdict(list)
    for _, rid, no, seq, name, sid, _ in sheet("RouteStation"):
        routes[rid] = (no, "마을" if no in ("광명01", "광명02") else "경기")
        if "미정차" not in name:
            gg[rid].append((int(seq), sid))
    links.update(gg)
    venues = {key: [] for key in VENUES}
    for rid, chain in sorted(links.items(), key=lambda item: routes[item[0]]):
        no, kind = routes[rid]
        for _, sid in chain:
            local[sid].add(no)
        if not kind and re.fullmatch(r"N\d+", no):
            kind = "심야"
        if kind not in {"간선", "지선", "광역", "심야", "순환", "마을", "경기", "인천"}:
            continue
        path = [dict(seq=n, **stops[k]) for n, k in sorted(chain) if k in stops]
        for key, v in VENUES.items():
            d, n, name = min(((GEO.inv(v["lng"], v["lat"], p["lng"], p["lat"])[2], p["seq"], p["name"])
                              for p in path), default=(float("inf"), 0, ""))
            if d <= 600:
                if any(k not in stops and k not in virtual for _, k in chain):
                    raise ValueError(f"{no} 좌표 누락")
                venues[key].append(dict(routeId=rid, routeNo=no, type=kind, nearSeq=n, nearStop=name,
                                        nearWalkM=round(d), stops=path))
    box = [dict(**s, routes=sorted(local[k])) for k, s in sorted(stops.items())
           if 37.495 <= s["lat"] <= 37.535 and 127.095 <= s["lng"] <= 127.150]
    dates = info["dates"]
    src = [f"서울시 {title} 정보(OA-{oid}, 갱신 {dates[svc]})" for oid, (svc, title) in DATA.items()]
    src += [f"경기버스정보 정류소정보·노선경유정보(생성 {dates['Station']}·{dates['RouteStation']})"]
    return dict(fetchedAt=info["fetchedAt"], source=" / ".join(src), sourceUrl=URL.format(21233),
                venueRoutes=venues, stops=box)


if __name__ == "__main__":
    env = load_env()
    try:
        data = build(collect())
        for key, group in data["venueRoutes"].items():
            print(key, len(group), [r["routeNo"] for r in group])
        if len(data["venueRoutes"]["KSPO"]) < 5 or not data["venueRoutes"]["GOCHEOK"]:
            raise ValueError("반경 내 노선 부족")
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        if len(raw.encode()) > 1_500_000 or mask(raw, env) != raw:
            raise ValueError("파일 크기 또는 키 검사 실패")
        print("정류소", len(data["stops"]), "bytes", len(raw.encode()))
        (CACHE / "bus.json").write_text(raw, encoding="utf-8")
    except Exception as ex:
        sys.exit(mask(str(ex), env))
