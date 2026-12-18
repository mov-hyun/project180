"""서울 실시간 인구(citydata_ppltn) 수집: 공연 당일 공연장·골목 주변을 5분 간격으로 기록한다.
사용: PYTHONPATH=. .venv/bin/python steps/collect_live.py [종료시각 HH:MM, 기본 02:30]
출력: cache/live/ppltn_YYYYMMDD.jsonl (응답 원문에서 필요한 필드만, 인증키는 저장하지 않는다)"""
import json, sys, time, urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path
import requests
from common import load_env

KST = timezone(timedelta(hours=9))
PLACES = ["올림픽공원", "잠실 관광특구", "고속터미널역", "고척돔"]
KEEP = ["AREA_NM", "AREA_CONGEST_LVL", "AREA_PPLTN_MIN", "AREA_PPLTN_MAX", "MALE_PPLTN_RATE", "FEMALE_PPLTN_RATE",
        "PPLTN_RATE_0", "PPLTN_RATE_10", "PPLTN_RATE_20", "PPLTN_RATE_30", "PPLTN_RATE_40", "PPLTN_RATE_50", "PPLTN_RATE_60", "PPLTN_RATE_70",
        "RESNT_PPLTN_RATE", "NON_RESNT_PPLTN_RATE", "PPLTN_TIME", "FCST_PPLTN"]

def main():
    key = load_env()["SEOUL_API_KEY"]
    end = sys.argv[1] if len(sys.argv) > 1 else "02:30"
    start = datetime.now(KST)
    h, m = map(int, end.split(":"))
    stop = start.replace(hour=h, minute=m, second=0, microsecond=0)
    if stop <= start: stop += timedelta(days=1)
    out = Path(__file__).resolve().parent.parent / "cache" / "live" / f"ppltn_{start:%Y%m%d}.jsonl"
    while datetime.now(KST) < stop:
        for name in PLACES:
            try:
                r = requests.get(f"http://openapi.seoul.go.kr:8088/{key}/json/citydata_ppltn/1/5/{urllib.parse.quote(name)}", timeout=20)
                rows = next((v for v in r.json().values() if isinstance(v, list) and v), None)
                rec = {"fetchedAt": datetime.now(KST).isoformat(timespec="seconds"), "place": name}
                rec.update({k: rows[0].get(k) for k in KEEP} if rows else {"error": "no data"})
            except Exception as e:  # 키가 섞인 URL이 로그에 남지 않게 종류만 적는다
                rec = {"fetchedAt": datetime.now(KST).isoformat(timespec="seconds"), "place": name, "error": type(e).__name__}
            with out.open("a", encoding="utf-8") as f: f.write(json.dumps(rec, ensure_ascii=False) + "\n")
        time.sleep(300)

if __name__ == "__main__":
    main()
