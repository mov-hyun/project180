"""실제 음식점이 몰린 곳: 서울 열린데이터 일반음식점·휴게음식점 인허가(자치구별 LOCALDATA_072404/072405) 중
영업 중인 점포를 공연장 근처와 귀갓길 길목 역 반경 안에서 센다. 상호는 쓰지 않고 좌표와 업태만 쓴다."""
from __future__ import annotations
import json, math, sys, time
from concurrent.futures import ThreadPoolExecutor
import requests
from pyproj import Transformer
from common import CACHE, load_env, mask, now_iso, read_json, write_json
from geo_shops import TM5174, CATS
from midway import MID

GU = {"SP": "송파구", "GN": "강남구", "GD": "강동구", "GJ": "광진구", "SD": "성동구", "SC": "서초구", "JG": "중구", "DD": "동대문구"}
# 고척스카이돔 쪽 길목 역이 있는 구
GU_G = {"GR": "구로구", "YD": "영등포구", "DJ": "동작구", "GA": "관악구"}
R_MID, R_NEAR = 400, 500


def fetch_gu(key, env, svc):
    rows, start, total = [], 1, None
    while total is None or start <= total:
        for attempt in range(4):
            try:
                d = requests.get(f"http://openapi.seoul.go.kr:8088/{key}/json/{svc}/{start}/{start + 999}/", timeout=60).json()
                break
            except Exception as ex:  # 키가 주소에 있으므로 가려서 출력
                print("retry", svc, start, mask(str(ex), env)[:80], flush=True); time.sleep(2 + attempt * 2)
        else:
            raise RuntimeError(f"{svc} {start} 실패")
        body = d.get(svc)
        if not body or "row" not in body:
            break
        total = body["list_total_count"]
        for r in body["row"]:
            if r.get("TRDSTATEGBN") == "01" and (r.get("X") or "").strip() and (r.get("Y") or "").strip():
                rows.append([r.get("UPTAENM", ""), r["X"].strip(), r["Y"].strip()])
        start += 1000
    print(svc, total, len(rows), flush=True)
    return rows


def fetch(env, gus=None, name="eats_raw.json"):
    gus = gus or GU
    cache = CACHE / name
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))
    key = env["SEOUL_API_KEY"]
    svcs = [f"LOCALDATA_{k}_{g}" for g in gus for k in ("072404", "072405")]
    with ThreadPoolExecutor(4) as ex:
        res = list(ex.map(lambda s: fetch_gu(key, env, s), svcs))
    rows = [r for rs in res for r in rs]
    data = {"fetchedAt": now_iso(), "services": svcs, "rows": rows}
    cache.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return data


def build():
    env = load_env()
    data = fetch(env)
    shops = read_json("shops.json")["items"]
    xy = read_json("routes.json")["stations"]
    near = [s for s in shops if not s.get("via")]
    targets = [{"id": "near", "name": "공연장 근처 방이동", "lat": sum(s["lat"] for s in near) / len(near), "lng": sum(s["lng"] for s in near) / len(near), "r": R_NEAR}]
    targets += [{"id": f"mid:{m}", "name": f"{m}역", "lat": xy[m][0], "lng": xy[m][1], "r": R_MID} for m in MID]
    # 고척스카이돔: 근처 가게 한가운데와 길목 역
    gs = read_json("shops-gocheok.json")
    gnear = [s for s in gs["items"] if not s.get("via")]
    targets.append({"id": "near:고척스카이돔", "name": "고척스카이돔 근처 고척동", "lat": sum(s["lat"] for s in gnear) / len(gnear), "lng": sum(s["lng"] for s in gnear) / len(gnear), "r": R_NEAR})
    targets += [{"id": m["id"], "name": f"{m['name']}역", "lat": m["lat"], "lng": m["lng"], "r": R_MID} for m in gs["midStations"]]
    graw = fetch(env, GU_G, "eats_raw_gocheok.json")
    data = {"fetchedAt": data["fetchedAt"], "rows": data["rows"] + graw["rows"]}
    to_tm = Transformer.from_crs("EPSG:4326", TM5174, always_xy=True)
    to_ll = Transformer.from_crs(TM5174, "EPSG:4326", always_xy=True)
    for t in targets:
        t["x"], t["y"] = to_tm.transform(t["lng"], t["lat"])
        t["total"], t["byCat"] = 0, {}
    points = []
    for u, xs, ys in data["rows"]:
        try:
            x, y = float(xs), float(ys)
        except ValueError:
            continue
        hit = None
        for t in targets:
            if abs(x - t["x"]) <= t["r"] and abs(y - t["y"]) <= t["r"] and math.hypot(x - t["x"], y - t["y"]) <= t["r"]:
                hit = t; break
        if not hit:
            continue
        cat = CATS.get(u, "기타")
        hit["total"] += 1
        hit["byCat"][cat] = hit["byCat"].get(cat, 0) + 1
        lng, lat = to_ll.transform(x, y)
        points.append([round(lat, 4), round(lng, 4)])
    places = [{"id": t["id"], "name": t["name"], "lat": round(t["lat"], 5), "lng": round(t["lng"], 5), "radius": t["r"], "total": t["total"],
               "night": sum(t["byCat"].get(c, 0) for c in ("치킨·호프", "주점", "고기구이")),
               "byCat": dict(sorted(t["byCat"].items(), key=lambda kv: -kv[1]))} for t in targets]
    src = {"name": "서울시 일반음식점·휴게음식점 인허가 정보(자치구별)", "provider": "서울 열린데이터광장", "gus": list(GU.values()) + list(GU_G.values()), "fetchedAt": data["fetchedAt"],
           "rule": f"영업 중인 점포만 · 길목 역 반경 {R_MID}m, 공연장 근처 반경 {R_NEAR}m"}
    write_json("eats.json", {"generatedAt": now_iso(), "source": src, "places": places})
    write_json("eats-points.json", {"points": points})
    return {"open_rows": len(data["rows"]), "points": len(points), "places": [(p["name"], p["total"], list(p["byCat"].items())[:3]) for p in places]}


if __name__ == "__main__":
    print(json.dumps(build(), ensure_ascii=False)[:2500])
