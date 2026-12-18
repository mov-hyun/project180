"""서울교통공사 첫차·막차(OA-15492, SearchFirstAndLastTrainbyLineServiceNew) 전 호선·방향·요일 수집 → cache/trains.json"""
import json, time, requests
from common import CACHE, load_env, mask, now_iso
env = load_env(); key = env["SEOUL_API_KEY"]; rows = []
for line in range(1, 10):
    for d in (1, 2):
        for dow in (1, 2, 3):
            url = f"http://openapi.seoul.go.kr:8088/{key}/json/SearchFirstAndLastTrainbyLineServiceNew/1/300/{line}호선/{d}/{dow}/"
            for attempt in range(3):
                try:
                    body = requests.get(url, timeout=30).json().get("SearchFirstAndLastTrainbyLineServiceNew") or {}
                    break
                except Exception as ex:
                    print("retry", line, d, dow, mask(str(ex), env)); time.sleep(2); body = {}
            got = body.get("row", [])
            for r in got:
                r["_line"], r["_dir"], r["_dow"] = line, d, dow
            rows += got
            print(line, d, dow, len(got))
(CACHE / "trains.json").write_text(json.dumps({"fetchedAt": now_iso(), "rows": rows}, ensure_ascii=False), encoding="utf-8")
