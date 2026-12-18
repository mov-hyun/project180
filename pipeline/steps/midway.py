"""귀갓길 길목 가게(시연용 가상 상점)와 가게별 메뉴·예시 사진 변주.
공연이 끝난 뒤 관객이 지하철로 지나가는 길목 역 가운데 지나가는 이동이 많은 역 주변에 가게를 둔다.
위치는 역 좌표에서 150~350m 떨어진 지점(가상), 행정동은 경계 자료로 찾는다."""
import json
import math
import random

from shapely.geometry import Point, shape

from common import CACHE, VENUES, now_iso, read_json, write_json
from geo_shops import NOUN, dist_m, walk_min

# 예보한 이동을 지하철 경로에 얹었을 때 지나가는 이동이 많은 역(환승역 위주)
MID = ["석촌", "천호", "군자", "종합운동장", "왕십리", "신논현", "고속터미널", "가락시장", "삼성", "강남", "강동", "아차산", "선정릉", "동대문역사문화공원", "답십리", "오금"]
# (사진, 대표 메뉴, 가격대, 공연일 한정 메뉴, 티켓 혜택)
VAR = {
    "한식": [("hansik", "국밥", "1만 원대", "공연일 든든 국밥 세트", "음료 1잔"), ("hansik2", "김치찌개", "9천 원대", "김치찌개 + 계란말이 세트", "공깃밥 추가"),
           ("hansik3", "돌솥비빔밥", "1만 원대", "돌솥비빔밥 + 된장국", "식혜 1잔")],
    "고기구이": [("gogi", "삼겹살", "1인 1만 5천 원대", "삼겹살 2인 + 된장찌개", "음료 1병")],
    "일식": [("ilsik", "라멘", "1만 원대", "앵콜 라멘 + 교자", "계란 추가"), ("ilsik2", "연어덮밥", "1만 3천 원대", "연어덮밥 + 미니 우동", "미소국 리필"),
           ("ilsik3", "돈가스", "1만 1천 원대", "돈가스 정식 + 음료", "밥·양배추 리필")],
    "치킨·호프": [("hof", "반반치킨", "2만 원대", "반반치킨 + 감자튀김", "치즈볼 3개"), ("hof2", "순살치킨", "2만 원대", "순살 한 마리 + 소스 2종", "감자튀김 추가")],
    "주점": [("hof3", "어묵탕·꼬치", "1만 5천 원대", "어묵탕 + 모둠 꼬치", "꼬치 2개 추가")],
    "분식": [("bunsik", "떡볶이", "5천 원대", "떼창 떡볶이 2인 세트", "튀김 2개 추가"), ("bunsik2", "라볶이", "6천 원대", "라볶이 + 모둠 튀김", "어묵 국물"),
           ("bunsik3", "우동", "7천 원대", "우동 + 유부초밥", "유부초밥 1개 추가")],
    "양식": [("yangsik", "수제버거", "1만 원대", "버거 + 감자튀김 세트", "감자튀김 큰 것으로"), ("yangsik2", "파스타", "1만 3천 원대", "토마토 파스타 + 마늘빵", "음료 1잔"),
           ("yangsik3", "피자", "1만 8천 원대", "마르게리타 한 판 + 피클", "음료 2잔")],
    "카페·디저트": [("cafe", "라떼", "5천 원대", "라떼 + 쿠키 세트", "쿠키 1개"), ("cafe2", "치즈케이크", "6천 원대", "아메리카노 + 치즈케이크", "사이즈 업"),
               ("cafe3", "크로플", "7천 원대", "크로플 + 차 세트", "아이스크림 추가"), ("cafe4", "딸기 케이크", "7천 원대", "딸기 케이크 + 라떼", "음료 500원 할인")],
    "중식": [("jungsik", "짜장면", "8천 원대", "짜장면 + 군만두 세트", "군만두 4개"), ("jungsik2", "짬뽕", "9천 원대", "짬뽕 + 미니 탕수육", "공깃밥")],
}
ROT = ["한식", "일식", "치킨·호프", "카페·디저트", "분식", "양식", "중식", "고기구이", "한식", "카페·디저트", "주점", "일식"]
DISCOUNT = ["전 메뉴 10% 할인", "세트 2천 원 할인", "전 메뉴 15% 할인"]
PER = 6   # 역마다 두는 가상 상점 수
BOARD_WAIT = 5   # 승강장에서 기다리는 시간(분)


def build():
    shops = read_json("shops.json")
    transit = read_json("transit.json")
    xy = read_json("routes.json")["stations"]
    homes = {h["station"]: h for h in transit["homes"]}
    board = {b["id"]: b for b in transit["boardingStations"]}
    kspo = VENUES["KSPO"]
    polys = [(f["properties"]["adm_cd2"][:8], f["properties"]["adm_nm"].split()[-1], shape(f["geometry"]))
             for f in json.loads((CACHE / "hjd.geojson").read_text(encoding="utf-8"))["features"] if f["properties"].get("sidonm") == "서울특별시"]
    # 지나가는 이동(예정 KSPO DOME 공연 예보 평균)
    routes = read_json("routes.json")
    sets = [routes["sets"][k] for e, k in routes["byEvent"].items() if e.startswith("kspo-2026") or e.startswith("kspo-2027")]
    rng = random.Random(1800)
    items = [s for s in shops["items"] if not s.get("via")]
    # 기존 가게: 업종 안에서 메뉴·사진을 돌려 가며 붙인다
    seen = {}
    for s in items:
        vs = VAR.get(s["category"]) or VAR["한식"]
        v = vs[seen.get(s["category"], 0) % len(vs)]
        seen[s["category"]] = seen.get(s["category"], 0) + 1
        s["photo"], s["mainMenu"] = v[0], {"name": v[1], "price": v[2]}
        if s["seed"].get("specialMenu"):
            s["seed"]["specialMenu"] = v[3]
        if s["seed"].get("ticketSet"):
            s["seed"]["ticketSet"] = v[4]
    mids, k = [], 0
    for mi, m in enumerate(MID):
        if m not in homes or m not in xy:
            continue
        # 공연장에서 그 역까지: 걸어가 타는 시간까지 합쳐 가장 빠른 탑승역
        opt = min(homes[m]["options"], key=lambda o: walk_min(kspo["lat"], kspo["lng"], board[o["boarding"]]["lat"], board[o["boarding"]]["lng"]) + o["rideMin"])
        b = board[opt["boarding"]]
        bw = walk_min(kspo["lat"], kspo["lng"], b["lat"], b["lng"])
        lat0, lng0 = xy[m]
        flow = round(sum(s["stops"].get(m, [0, 0])[0] for s in sets) / max(1, len(sets)))
        mids.append({"id": f"mid:{m}", "name": m, "lat": lat0, "lng": lng0, "board": b["name"], "boardWalk": bw, "rideMin": opt["rideMin"], "route": opt["route"], "passFlow": flow})
        for j in range(PER):
            cat = ROT[(mi * 5 + j) % len(ROT)]
            vs = VAR[cat]
            v = vs[seen.get(cat, 0) % len(vs)]
            seen[cat] = seen.get(cat, 0) + 1
            ang, r = math.radians(360 / PER * j + rng.uniform(-20, 20)), rng.uniform(120, 380)
            lat = round(lat0 + r * math.cos(ang) / 111000, 4)
            lng = round(lng0 + r * math.sin(ang) / (111000 * math.cos(math.radians(lat0))), 4)
            code, dname = next(((c, n) for c, n, g in polys if g.contains(Point(lng, lat))), ("", ""))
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
            items.append({"id": f"m{mi:02d}{j}", "name": f"{m} {chr(65 + j)} {NOUN.get(cat, cat)}", "category": cat, "dong": code, "dongName": dname,
                          "lat": lat, "lng": lng, "nearStation": m, "nearStationId": f"mid:{m}", "walkMinToStation": w, "walkMinFromVenue": travel,
                          "closesAt": rng.choice(["22:30", "23:00", "23:00", "23:30"]), "stayOptions": stay, "seed": seed,
                          "mainMenu": {"name": v[1], "price": v[2]}, "photo": v[0],
                          "via": {"station": m, "board": b["name"], "boardWalk": bw, "rideMin": opt["rideMin"], "travelMin": travel, "lat": lat0, "lng": lng0, "passFlow": flow}})
            k += 1
    shops["items"] = items
    shops["midStations"] = mids
    shops["generatedAt"] = now_iso()
    shops["notice"] = ("상호·등록 내용·선택/방문 수는 모두 시연용 가상 데이터입니다. 공연장 근처 가게의 위치와 업종 분포는 인허가 데이터(영업 중 점포)를 따르고, "
                       "귀갓길 길목 가게는 지나가는 이동이 많은 역 주변에 임의로 둔 가상 상점입니다.")
    write_json("shops.json", shops)
    return len(items), [(m["name"], m["board"], m["rideMin"], m["passFlow"]) for m in mids]


if __name__ == "__main__":
    print(build())
