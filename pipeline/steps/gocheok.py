"""고척스카이돔용 관객 자료: 막차(transit-gocheok.json)와 가게(shops-gocheok.json).
- 탑승역: 구일·개봉(1호선). 길목 역: 예보한 이동이 많이 지나가는 역.
- 공연장 근처 가게: 구로구 음식점 인허가(영업 중) 가운데 공연장 반경 900m 안 점포의 위치·업태만 쓴다. 상호·등록 내용은 모두 가상.
- 길목 가게: 길목 역 주변에 임의로 둔 가상 상점(midway.py와 같은 방식)."""
import json, math, random
from pyproj import Transformer
from shapely.geometry import Point, shape
from common import CACHE, VENUES, now_iso, read_json, write_json
from geo_shops import TM5174, CATS, NOUN, dist_m, walk_min
from midway import VAR, ROT, DISCOUNT, BOARD_WAIT
import transit

GMID = ["구로", "신도림", "영등포", "신길", "대방", "노량진", "영등포구청", "문래", "당산", "대림", "구로디지털단지", "개봉"]
PER, NEAR_R, NEAR_N = 5, 900, 18


def build():
    net = read_json("railnet.json")["stations"]
    g = VENUES["GOCHEOK"]
    board = [{"id": "guil", "name": "구일", "lines": ["1"], "lat": net["구일"][0], "lng": net["구일"][1]},
             {"id": "gaebong", "name": "개봉", "lines": ["1"], "lat": net["개봉"][0], "lng": net["개봉"][1]}]
    homes_list = transit.build(boarding=board, mid=GMID, out="transit-gocheok.json", prefer_short=True)
    homes = {h["station"]: h for h in homes_list}
    bmap = {b["id"]: b for b in board}
    polys = [(f["properties"]["adm_cd2"][:8], f["properties"]["adm_nm"].split()[-1], shape(f["geometry"]))
             for f in json.loads((CACHE / "hjd.geojson").read_text(encoding="utf-8"))["features"] if f["properties"].get("sidonm") == "서울특별시"]
    dong_of = lambda lat, lng: next(((c, n) for c, n, p in polys if p.contains(Point(lng, lat))), ("", ""))
    routes = read_json("routes.json")
    sets = [routes["sets"][k] for e, k in routes["byEvent"].items() if e.startswith("gocheok-2026") or e.startswith("gocheok-2027")]
    rng = random.Random(1801)
    seen, items = {}, []

    def variant(cat):
        vs = VAR.get(cat) or VAR["한식"]
        v = vs[seen.get(cat, 0) % len(vs)]
        seen[cat] = seen.get(cat, 0) + 1
        return v

    # 1) 공연장 근처: 인허가 위치·업태
    raw = json.loads((CACHE / "eats_raw_gocheok.json").read_text(encoding="utf-8"))
    to_tm = Transformer.from_crs("EPSG:4326", TM5174, always_xy=True)
    to_ll = Transformer.from_crs(TM5174, "EPSG:4326", always_xy=True)
    vx, vy = to_tm.transform(g["lng"], g["lat"])
    cand = []
    for u, xs, ys in raw["rows"]:
        cat = CATS.get(u)
        if not cat or cat == "패스트푸드":
            continue
        try:
            x, y = float(xs), float(ys)
        except ValueError:
            continue
        if math.hypot(x - vx, y - vy) <= NEAR_R:
            lng, lat = to_ll.transform(x, y)
            cand.append((cat, round(lat, 4), round(lng, 4)))
    rng.shuffle(cand)
    per, picked = {}, []
    for c in cand:
        if per.get(c[0], 0) >= 3:
            continue
        per[c[0]] = per.get(c[0], 0) + 1
        picked.append(c)
        if len(picked) == NEAR_N:
            break
    for i, (cat, lat, lng) in enumerate(picked):
        v = variant(cat)
        st = min(board, key=lambda s: dist_m(lat, lng, s["lat"], s["lng"]))
        code, dname = dong_of(lat, lng)
        reg = rng.random() < 0.65
        pre = rng.randint(3, 25) if reg else 0
        seed = {"registered": reg, "preselect": pre, "visits": rng.randint(0, pre // 2) if pre else 0}
        if reg:
            seed.update({"extendedUntil": rng.choice(["23:00", "23:30", "24:00", "24:30"]), "takeoutQty": rng.choice([20, 30, 40, 50]), "specialMenu": v[3]})
            if i % 3 != 0:
                seed["ticketSet"] = DISCOUNT[i % 3] if i % 2 == 0 else v[4]
        stay = [{"type": "식사", "minutes": 25 if cat in ("분식", "카페·디저트") else 45}]
        if cat in ("분식", "치킨·호프", "카페·디저트", "한식", "중식"):
            stay.append({"type": "포장", "minutes": 10})
        items.append({"id": f"g{i:03d}", "venue": g["name"], "name": f"고척 {chr(65 + i)} {NOUN.get(cat, cat)}", "category": cat, "dong": code, "dongName": dname,
                      "lat": lat, "lng": lng, "nearStation": st["name"], "nearStationId": st["id"], "walkMinToStation": walk_min(lat, lng, st["lat"], st["lng"]),
                      "walkMinFromVenue": walk_min(g["lat"], g["lng"], lat, lng), "closesAt": rng.choice(["22:00", "22:00", "22:30", "23:00"]),
                      "stayOptions": stay, "seed": seed, "mainMenu": {"name": v[1], "price": v[2]}, "photo": v[0]})

    # 2) 귀갓길 길목 역 주변(가상)
    mids, k = [], 0
    for mi, m in enumerate(GMID):
        if m not in homes or m not in net:
            continue
        opt = min(homes[m]["options"], key=lambda o: walk_min(g["lat"], g["lng"], bmap[o["boarding"]]["lat"], bmap[o["boarding"]]["lng"]) + o["rideMin"])
        b = bmap[opt["boarding"]]
        bw = walk_min(g["lat"], g["lng"], b["lat"], b["lng"])
        lat0, lng0 = net[m]
        flow = round(sum(s["stops"].get(m, [0, 0])[0] for s in sets) / max(1, len(sets)))
        mids.append({"id": f"mid:{m}", "name": m, "lat": lat0, "lng": lng0, "board": b["name"], "boardWalk": bw, "rideMin": opt["rideMin"], "route": opt["route"], "passFlow": flow})
        for j in range(PER):
            cat = ROT[(mi * 5 + j + 3) % len(ROT)]
            v = variant(cat)
            ang, r = math.radians(360 / PER * j + rng.uniform(-20, 20)), rng.uniform(120, 380)
            lat = round(lat0 + r * math.cos(ang) / 111000, 4)
            lng = round(lng0 + r * math.sin(ang) / (111000 * math.cos(math.radians(lat0))), 4)
            code, dname = dong_of(lat, lng)
            w = walk_min(lat, lng, lat0, lng0)
            travel = bw + BOARD_WAIT + opt["rideMin"] + w
            reg = rng.random() < 0.8
            pre = rng.randint(4, 28) if reg else 0
            seed = {"registered": reg, "preselect": pre, "visits": rng.randint(0, pre // 2) if pre else 0}
            if reg:
                seed.update({"extendedUntil": rng.choice(["23:30", "24:00", "24:30", "25:00"]), "takeoutQty": rng.choice([20, 30, 40]),
                             "specialMenu": v[3], "ticketSet": DISCOUNT[k % 3] if k % 2 == 0 else v[4]})
            stay = [{"type": "식사", "minutes": 25 if cat in ("분식", "카페·디저트") else 45}]
            if cat in ("분식", "치킨·호프", "카페·디저트", "한식", "중식"):
                stay.append({"type": "포장", "minutes": 10})
            items.append({"id": f"gm{mi:02d}{j}", "venue": g["name"], "name": f"{m} {chr(65 + j)} {NOUN.get(cat, cat)}", "category": cat, "dong": code, "dongName": dname,
                          "lat": lat, "lng": lng, "nearStation": m, "nearStationId": f"mid:{m}", "walkMinToStation": w, "walkMinFromVenue": travel,
                          "closesAt": rng.choice(["22:30", "23:00", "23:00", "23:30"]), "stayOptions": stay, "seed": seed,
                          "mainMenu": {"name": v[1], "price": v[2]}, "photo": v[0],
                          "via": {"station": m, "board": b["name"], "boardWalk": bw, "rideMin": opt["rideMin"], "travelMin": travel, "lat": lat0, "lng": lng0, "passFlow": flow}})
            k += 1
    write_json("shops-gocheok.json", {
        "generatedAt": now_iso(), "venue": g["name"],
        "notice": "상호·등록 내용·선택/방문 수는 모두 시연용 가상 데이터입니다. 공연장 근처 가게의 위치와 업종은 구로구 음식점 인허가 자료(영업 중 점포)를 따르고, 길목 가게는 지나가는 이동이 많은 역 주변에 임의로 둔 가상 상점입니다.",
        "pilotArea": {"stations": board, "source": "서울 열린데이터광장 서울시 구로구 일반음식점·휴게음식점 인허가 정보(영업 중, 공연장 반경 900m)", "fetchedAt": raw["fetchedAt"]},
        "items": items, "midStations": mids})
    return {"homes": len(homes_list), "near": len(picked), "nearCand": len(cand), "items": len(items), "mids": [(m["name"], m["board"], m["rideMin"], m["passFlow"]) for m in mids]}


if __name__ == "__main__":
    print(json.dumps(build(), ensure_ascii=False))
