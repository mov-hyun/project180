"""공연 당일 실시간 인구 기록(cache/live/ppltn_YYYYMMDD.jsonl) → public/data/live.json
사용: PYTHONPATH=.:steps .venv/bin/python steps/live_summary.py
공연장 일대(올림픽공원) 5분 단위 인구 범위와, 공연 중 성별·나이대·비거주 비율을 공연 id별로 정리한다."""
import json, statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLACE = {"KSPO DOME": "올림픽공원"}
AGES = ["0", "10", "20", "30", "40", "50", "60", "70"]

def mins(t):  # "2026-12-18 22:05" → 그날 0시부터의 분(자정 넘으면 24시 이후로)
    d, hm = t.split(" "); h, m = map(int, hm.split(":")); return h * 60 + m

def main():
    events = json.loads((ROOT.parent / "public/data/events.json").read_text())["events"]
    out = {}
    for f in sorted((ROOT / "cache/live").glob("ppltn_*.jsonl")):
        day = f.stem.split("_")[1]; date = f"{day[:4]}-{day[4:6]}-{day[6:]}"
        rows = [json.loads(l) for l in f.read_text().splitlines() if l.strip()]
        for ev in events:
            place = PLACE.get(ev["venue"])
            if ev["date"] != date or not place: continue
            by = {}
            for r in rows:
                if r.get("place") != place or r.get("error") or not r.get("PPLTN_TIME"): continue
                d, _ = r["PPLTN_TIME"].split(" ")
                t = mins(r["PPLTN_TIME"]) + (1440 if d > date else 0)
                by[t] = r
            ts = sorted(by)
            if len(ts) < 12: continue
            series = [[t, int(by[t]["AREA_PPLTN_MIN"]), int(by[t]["AREA_PPLTN_MAX"])] for t in ts]
            mid = {t: (lo + hi) / 2 for t, lo, hi in series}
            sh, sm = map(int, ev["start"].split(":")); start = sh * 60 + sm
            end = int(ev["endEstimate"][:2]) * 60 + int(ev["endEstimate"][3:])
            during = [t for t in ts if start + 30 <= t <= end - 30]
            before = [t for t in ts if t <= start - 90]
            if not during: continue
            peak = statistics.median(mid[t] for t in during)
            # 빠져나가기 시작: 공연 중 수준(90% 이상)을 마지막으로 지킨 시각
            hold = max((t for t in ts if t >= start and mid[t] >= peak * 0.9), default=None)
            avg = lambda k: round(statistics.mean(float(by[t][k]) for t in during), 1)
            out[ev["id"]] = {
                "place": place, "from": ts[0], "to": ts[-1], "series": series,
                "before": round(statistics.median(mid[t] for t in before)) if before else None,
                "peak": round(peak), "holdUntil": hold, "last": round(mid[ts[-1]]),
                "femalePct": avg("FEMALE_PPLTN_RATE"), "nonResidentPct": avg("NON_RESNT_PPLTN_RATE"),
                "ages": {a: avg(f"PPLTN_RATE_{a}") for a in AGES},
            }
    dst = ROOT.parent / "public/data/live.json"
    dst.write_text(json.dumps({"source": "서울 실시간 도시데이터(서울특별시·KT) 실시간 인구", "items": out}, ensure_ascii=False, separators=(",", ":")))
    for k, v in out.items(): print(k, v["place"], v["from"], v["to"], "전", v["before"], "공연 중", v["peak"], "유지", v["holdUntil"], "마지막", v["last"], "여성", v["femalePct"], "비거주", v["nonResidentPct"], v["ages"])

if __name__ == "__main__":
    main()
