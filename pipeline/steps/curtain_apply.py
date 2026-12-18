"""끝나는 시각 예상을 학습 모델 값으로 바꾼다 (encore.py 다음에 돌린다).
사용: PYTHONPATH=.:steps .venv/bin/python steps/curtain_apply.py

2026년 KSPO DOME 17회 채점(평균 오차): 공지 그대로 37.0분, 가수별 지난 기록 21.9분, 학습 모델 15.4분,
학습 모델을 그 가수의 지난 공연 길이 범위 안으로 맞춘 값 15.1분 → 마지막 것을 쓴다.
모델 값은 cache/curtain_model.json (종료 기록 136건 학습, 공연별 예상 종료 분)."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODEL = json.loads((ROOT / "cache" / "curtain_model.json").read_text(encoding="utf-8"))["items"]

def apply(path: Path):
    doc = json.loads(path.read_text(encoding="utf-8"))
    out = []
    for e in doc["events"]:
        enc, m = e.get("encore"), MODEL.get(e["id"])
        if not enc or m is None:
            continue
        start = int(e["start"][:2]) * 60 + int(e["start"][3:5])
        enc.setdefault("artistEndMin", enc["endMin"])          # 가수별 지난 기록만으로 낸 값은 남겨 둔다
        est = m
        if enc["n"] >= 2 and enc.get("minMin") is not None:
            est = min(max(m, start + enc["minMin"]), start + enc["maxMin"])
        enc.update(endMin=int(round(est / 5) * 5), modelMin=m, by="model")
        out.append((e["id"], e["artist"][:10], enc["artistEndMin"], enc["endMin"]))
    path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return out

if __name__ == "__main__":
    for p in (ROOT.parent / "public" / "data" / "events.json", ROOT / "out" / "events.json"):
        rows = apply(p)
    f = lambda t: f"{t // 60:02d}:{t % 60:02d}"
    for i, a, old, new in rows:
        print(i, a, "가수 기록", f(old), "→", f(new))
