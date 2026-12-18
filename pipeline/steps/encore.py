"""가수별 과거 공연의 실제 소요 시간 사례(cache/encore.json, Codex 조사)로
다가오는 공연의 '앵콜 포함 예상 마감'을 붙인다. 공식 종료 시각이 아니라 비공식 추정이다.

- 예상 마감 = 공지 시작 시각 + (같은 가수의 지난 단독 공연이 실제로 걸린 시간의 중앙값), 5분 단위
- 공지된 종료 시각보다 이르게 잡지는 않는다. 사례가 없으면 붙이지 않는다.
"""
import json
from statistics import median

from common import CACHE, read_json, write_json


def _min(hhmm):
    h, m = map(int, hhmm.split(":"))
    return h * 60 + m


def _actual(s):
    """실제 소요 시간(분): 기사·기록에 적힌 값, 없으면 공지 시작~실제 종료."""
    if s.get("actualMin"):
        return s["actualMin"]
    if s.get("start") and s.get("endTime"):
        d = _min(s["endTime"]) - _min(s["start"])
        return d + 1440 if d < 0 else d
    return None


def build():
    path = CACHE / "encore.json"
    doc = read_json("events.json")
    events = doc["events"]
    if not path.exists():
        return 0
    src = json.loads(path.read_text(encoding="utf-8"))
    done = 0
    for e in events:
        e.pop("encore", None)
        if e["kind"] != "upcoming":
            continue
        a = src["artists"].get(e["artist"])
        samples = [(s, _actual(s)) for s in (a or {}).get("samples", []) if s.get("url")]
        samples = [(s, v) for s, v in samples if v]
        if not samples:
            continue
        actual = median(v for _, v in samples)
        end = _min(e["start"]) + actual
        # 공지된 종료 시각보다 이르게 잡지는 않는다
        if e["durationMin"]:
            end = max(end, _min(e["start"]) + e["durationMin"])
        e["encore"] = {
            "endMin": int(round(end / 5) * 5), "n": len(samples), "actualMedianMin": int(round(actual)),
            # 이번 공연의 공지(없으면 150분 가정) 길이보다 10분 넘게 길었던 기록 수, 가장 짧았던·길었던 기록
            "over": sum(1 for _, v in samples if v > (e["durationMin"] or 150) + 10),
            "minMin": int(round(min(v for _, v in samples))), "maxMin": int(round(max(v for _, v in samples))),
            "confidence": (a.get("summary") or {}).get("confidence") or "낮음",
            "sources": [s["url"] for s, _ in samples][:4],
        }
        done += 1
    write_json("events.json", doc)
    return done


if __name__ == "__main__":
    print("encore", build())
