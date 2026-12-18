"""서울시 역사마스터 정보(OA-21232, subwayStationMaster): 역 이름·호선·좌표 → cache/stations.json"""
import json, time, requests
from common import CACHE, load_env, mask, now_iso
env = load_env(); key = env["SEOUL_API_KEY"]; rows = []
for start in range(1, 3000, 1000):
    url = f"http://openapi.seoul.go.kr:8088/{key}/json/subwayStationMaster/{start}/{start + 999}/"
    body = {}
    for attempt in range(3):
        try:
            body = requests.get(url, timeout=30).json().get("subwayStationMaster") or {}
            break
        except Exception as ex:
            print("retry", start, mask(str(ex), env)); time.sleep(2)
    got = body.get("row", [])
    rows += got
    print(start, len(got), body.get("list_total_count"))
    if len(got) < 1000:
        break
(CACHE / "stations.json").write_text(json.dumps({"fetchedAt": now_iso(), "rows": rows}, ensure_ascii=False), encoding="utf-8")
