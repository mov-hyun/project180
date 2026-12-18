"""geo/dongs.geojson · shops.json 생성.
- 경계: vuski/admdongkor ver20261001 (행정동 경계) → 대상 구만, 단순화.
- 가게: 서울 열린데이터 송파구 일반음식점(OA-18675, LOCALDATA_072404_SP)·휴게음식점(LOCALDATA_072405_SP) 인허가 중
  영업 중이고 방이1·2동 경계 안에 있는 점포의 좌표·업태 분포만 사용. 상호는 전부 가상(시연용)."""
from __future__ import annotations
import json, math, random, time
import requests
from pyproj import Transformer
from shapely.geometry import shape, mapping, Point
from common import CACHE, VENUES, load_env, mask, now_iso, read_json, write_json

GUS = {"송파구", "강동구", "강남구", "서초구", "광진구", "성동구", "구로구", "영등포구", "양천구", "금천구", "동작구", "관악구"}
PILOT = {"11710561": "방이1동", "11710562": "방이2동"}
TM5174 = ("+proj=tmerc +lat_0=38 +lon_0=127.0028902777778 +k=1 +x_0=200000 +y_0=500000 "
          "+ellps=bessel +units=m +no_defs +towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43")
STATIONS = [  # 시범 권역 주변 탑승역 (좌표: 공개 지도 기준 근사)
    {"id": "olympicpark", "name": "올림픽공원", "lines": ["5", "9"], "lat": 37.5162, "lng": 127.1309},
    {"id": "bangi", "name": "방이", "lines": ["5"], "lat": 37.5087, "lng": 127.1262},
    {"id": "mongchon", "name": "몽촌토성", "lines": ["8"], "lat": 37.5174, "lng": 127.1127},
    {"id": "hanseong", "name": "한성백제", "lines": ["9"], "lat": 37.5165, "lng": 127.1162},
    {"id": "songpanaru", "name": "송파나루", "lines": ["9"], "lat": 37.5103, "lng": 127.1122},
    {"id": "jamsil", "name": "잠실", "lines": ["2", "8"], "lat": 37.5133, "lng": 127.1001},
]
CATS = {  # 인허가 업태 → 화면 업종
    "한식": "한식", "분식": "분식", "일식": "일식", "중국식": "중식", "경양식": "양식", "호프/통닭": "치킨·호프",
    "통닭(치킨)": "치킨·호프", "정종/대포집/소주방": "주점", "커피숍": "카페·디저트", "과자점": "카페·디저트",
    "김밥(도시락)": "분식", "식육(숯불구이)": "고기구이", "패스트푸드": "패스트푸드", "까페": "카페·디저트",
}
NAME_STEMS = ["앵콜", "커튼콜", "막차", "달빛", "귀갓길", "세트리스트", "응원봉", "골목불빛", "리허설", "떼창",
              "퇴근길", "스탠딩", "객석", "무대뒤", "하이터치", "엔딩", "오프닝", "플로어", "돔뒷길", "한밤"]
# 가게는 시연용 가상 상점이라 지어낸 상호 대신 "A 한식당"처럼 기호+업종으로 부른다
NOUN = {"한식": "한식당", "일식": "일식당", "분식": "분식집", "치킨·호프": "호프집", "카페·디저트": "카페", "양식": "양식당", "주점": "주점", "고기구이": "고깃집", "중식": "중식당", "패스트푸드": "버거집"}
SUFFIX = {"한식": ["국밥", "백반", "찌개집"], "분식": ["떡볶이", "김밥", "우동"], "일식": ["라멘", "덮밥", "이자카야"],
          "중식": ["짜장", "마라탕"], "양식": ["파스타", "버거"], "치킨·호프": ["치킨", "호프"], "주점": ["포차", "술집"],
          "카페·디저트": ["커피", "디저트", "베이글"], "고기구이": ["삼겹살", "갈비"], "패스트푸드": ["버거", "핫도그"]}
MENUS = {"한식": "공연일 든든 국밥 세트", "분식": "떼창 떡볶이 2인 세트", "일식": "앵콜 라멘 + 교자", "중식": "커튼콜 짜장 세트",
         "양식": "공연일 버거 세트", "치킨·호프": "응원봉 치킨 반반 포장", "주점": "막차 전 한 잔 세트", "카페·디저트": "세트리스트 라떼 + 쿠키",
         "고기구이": "퇴장 후 삼겹 2인 세트", "패스트푸드": "귀갓길 핫도그 포장"}
# 공연 티켓을 보여 주면 주는 것(시연용 등록 가게 세 곳 중 두 곳에 붙인다)
# 시연용 가상 상점의 대표 메뉴와 가격대(업종별 예시)
MAIN = {"한식": ("국밥", "1만 원대"), "분식": ("떡볶이", "5천 원대"), "일식": ("라멘", "1만 원대"), "중식": ("짜장면", "8천 원대"),
        "양식": ("파스타", "1만 5천 원대"), "치킨·호프": ("치킨", "2만 원대"), "주점": ("안주 한 접시", "1만 5천 원대"),
        "카페·디저트": ("아메리카노", "5천 원대"), "고기구이": ("삼겹살 1인분", "1만 5천 원대"), "패스트푸드": ("버거 세트", "8천 원대")}
TICKETS = {"한식": "음료 1잔", "분식": "튀김 2개 추가", "일식": "계란 추가", "중식": "군만두 4개", "양식": "감자튀김 큰 것으로",
           "치킨·호프": "치즈볼 3개", "주점": "기본 안주 1개", "카페·디저트": "사이즈 업", "고기구이": "된장찌개", "패스트푸드": "음료 1잔"}


def dist_m(a, b, c, d):
    p = math.pi / 180
    x = (d - b) * p * math.cos((a + c) / 2 * p)
    y = (c - a) * p
    return math.hypot(x, y) * 6371000


def walk_min(a, b, c, d):
    return max(2, round(dist_m(a, b, c, d) * 1.3 / 75))  # 직선거리×1.3, 분당 75m


def build_geo():
    g = json.loads((CACHE / "hjd.geojson").read_text(encoding="utf-8"))
    feats, polys = [], {}
    # 예보·실측·평소 패턴 상위 5곳에 한 번이라도 오른 동은 구와 상관없이 경계를 넣는다
    need = set()
    try:
        for fc in read_json("forecasts.json")["forecasts"]:
            need.update(x["dong"] for x in fc["predicted"])
            need.update(x["dong"] for x in (fc["actual"] or []))
            need.update(fc["naive"]["top5"])
    except FileNotFoundError:
        pass
    for f in g["features"]:
        p = f["properties"]
        code = p["adm_cd2"][:8]
        if p.get("sidonm") != "서울특별시" or (p.get("sggnm") not in GUS and code not in need):
            continue
        geom = shape(f["geometry"])
        polys[code] = geom
        s = geom.simplify(0.00025, preserve_topology=True)
        m = mapping(s)

        def rnd(c):
            return [rnd(x) for x in c] if isinstance(c[0], (list, tuple)) else [round(c[0], 5), round(c[1], 5)]
        m = {"type": m["type"], "coordinates": rnd(m["coordinates"])}
        c = geom.representative_point()
        feats.append({"type": "Feature", "geometry": m,
                      "properties": {"code": code, "name": p["adm_nm"].split()[-1], "gu": p["sggnm"],
                                     "cx": round(c.x, 5), "cy": round(c.y, 5)}})
    out = {"type": "FeatureCollection", "source": "vuski/admdongkor ver20261001", "features": feats}
    path = write_json("geo/dongs.geojson", out)
    return polys, path.stat().st_size, len(feats)


def fetch_permits(env):
    cache = CACHE / "permits.json"
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))
    key = env.get("SEOUL_API_KEY")
    if not key:
        return None
    rows = []
    for svc in ("LOCALDATA_072404_SP", "LOCALDATA_072405_SP"):
        start = 1
        while True:
            url = f"http://openapi.seoul.go.kr:8088/{key}/json/{svc}/{start}/{start + 999}/"
            try:
                d = requests.get(url, timeout=40).json()
            except Exception as ex:  # 키가 URL에 있으므로 예외 메시지는 가려서 출력
                print("permit fetch error", mask(str(ex), env)); time.sleep(2); continue
            body = d.get(svc)
            if not body or "row" not in body:
                break
            for r in body["row"]:
                if r.get("TRDSTATEGBN") == "01" and "방이동" in (r.get("SITEWHLADDR") or "") + (r.get("RDNWHLADDR") or ""):
                    rows.append({"u": r.get("UPTAENM", ""), "x": (r.get("X") or "").strip(), "y": (r.get("Y") or "").strip(),
                                 "n": r.get("BPLCNM", ""), "svc": svc})
            start += 1000
            if start > body["list_total_count"]:
                break
    cache.write_text(json.dumps({"fetchedAt": now_iso(), "rows": rows}, ensure_ascii=False), encoding="utf-8")
    return json.loads(cache.read_text(encoding="utf-8"))


def build_shops(polys, env):
    data = fetch_permits(env)
    tf = Transformer.from_crs(TM5174, "EPSG:4326", always_xy=True)
    by_dong = {k: [] for k in PILOT}
    real_names = set()
    for r in (data or {}).get("rows", []):
        real_names.add(r["n"])
        try:
            lng, lat = tf.transform(float(r["x"]), float(r["y"]))
        except ValueError:
            continue
        pt = Point(lng, lat)
        for code in PILOT:
            if polys[code].contains(pt):
                by_dong[code].append({"cat": CATS.get(r["u"], None), "raw": r["u"], "lat": lat, "lng": lng})
    stats = {}
    rng = random.Random(180)
    shops, used = [], set()
    kspo = VENUES["KSPO"]
    for code, name in PILOT.items():
        pts = by_dong[code]
        cat_count = {}
        for p in pts:
            c = p["cat"] or "기타"
            cat_count[c] = cat_count.get(c, 0) + 1
        stats[code] = {"dongName": name, "openCount": len(pts),
                       "byCategory": dict(sorted(cat_count.items(), key=lambda x: -x[1]))}
        cand = [p for p in pts if p["cat"]]
        rng.shuffle(cand)
        # 업종이 고르게 보이도록 업종별 최대 3곳, 동당 12곳
        picked, per = [], {}
        for p in cand:
            if per.get(p["cat"], 0) >= 3:
                continue
            per[p["cat"]] = per.get(p["cat"], 0) + 1
            picked.append(p)
            if len(picked) == 12:
                break
        for i, p in enumerate(picked, 1):
            for _ in range(50):
                nm = f"{rng.choice(NAME_STEMS)} {rng.choice(SUFFIX[p['cat']])}"
                if nm not in used and nm not in real_names:
                    break
            used.add(nm)
            lat, lng = round(p["lat"], 4), round(p["lng"], 4)
            st = min(STATIONS, key=lambda s: dist_m(lat, lng, s["lat"], s["lng"]))
            registered = rng.random() < 0.6
            pre = rng.randint(3, 25) if registered else 0
            seed = {"registered": registered, "preselect": pre, "visits": rng.randint(0, pre // 2) if pre else 0}
            if registered:
                seed.update({"extendedUntil": rng.choice(["23:00", "23:30", "24:00", "24:30"]),
                             "takeoutQty": rng.choice([20, 30, 40, 50]), "specialMenu": MENUS[p["cat"]]})
                if len(shops) % 3 != 0:
                    seed["ticketSet"] = TICKETS[p["cat"]]
            takeout = p["cat"] in ("분식", "치킨·호프", "카페·디저트", "패스트푸드", "한식", "중식")
            stay = [{"type": "식사", "minutes": 25 if p["cat"] in ("분식", "카페·디저트", "패스트푸드") else 45}]
            if takeout:
                stay.append({"type": "포장", "minutes": 10})
            shops.append({
                "id": f"s{code[-3:]}{i:02d}", "name": f"{chr(65 + len(shops))} {NOUN.get(p['cat'], p['cat'])}", "category": p["cat"], "dong": code, "dongName": name,
                "lat": lat, "lng": lng, "nearStation": st["name"], "nearStationId": st["id"],
                "walkMinToStation": walk_min(lat, lng, st["lat"], st["lng"]),
                "walkMinFromVenue": walk_min(kspo["lat"], kspo["lng"], lat, lng),
                "closesAt": rng.choice(["22:00", "22:00", "22:30", "23:00"]),
                "stayOptions": stay, "seed": seed, "mainMenu": {"name": MAIN[p["cat"]][0], "price": MAIN[p["cat"]][1]},
            })
    write_json("shops.json", {
        "generatedAt": now_iso(),
        "notice": "상호·등록 내용·선택/방문 수는 모두 시연용 가상 데이터입니다. 위치와 업종 분포만 인허가 데이터(영업 중 점포)를 따릅니다.",
        "pilotArea": {"dongs": PILOT, "stats": stats, "stations": STATIONS,
                      "source": "서울 열린데이터광장 서울시 송파구 일반음식점·휴게음식점 인허가 정보(영업 중, 방이1·2동 경계 내)",
                      "fetchedAt": (data or {}).get("fetchedAt")},
        "items": shops})
    return stats, len(shops)


if __name__ == "__main__":
    env = load_env()
    polys, size, n = build_geo()
    print("geo", n, "features", size, "bytes")
    stats, n = build_shops(polys, env)
    print("shops", n, {k: (v["openCount"], list(v["byCategory"].items())[:6]) for k, v in stats.items()})
