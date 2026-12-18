"""자료를 넓혀 다시 한 학습 시험(codex-work/dev/pipeline/expanded)의 결과 표를 화면용으로 간추린다.
운영 예보 방식은 바꾸지 않는다. 숫자는 tune_test.csv · tune_rolling.csv · summary.json 에서 그대로 읽는다."""
import csv, json
from pathlib import Path
from common import now_iso, write_json

SRC = Path(__file__).resolve().parents[3] / "codex-work" / "dev" / "pipeline" / "expanded"
LABEL = {"mean": "공연장 과거 평균", "ridge_full_16": "릿지 · 기본 설정", "tree_6_4_100": "LightGBM · 기본 설정",
         "tree_3_10_20": "LightGBM · 고른 설정", "ridge_time_64": "릿지 · 고른 설정(일정 변수)"}


def build():
    rd = lambda n: list(csv.DictReader(open(SRC / n, encoding="utf-8-sig")))
    test = {r["method"]: r for r in rd("tune_test.csv")}
    roll = rd("tune_rolling.csv")
    s = json.loads((SRC / "summary.json").read_text(encoding="utf-8"))
    n = len(roll)
    out = {"generatedAt": now_iso(), "samples": s["decisions"]["사용"], "before": s["old"], "venues": s["venues"], "artists": s["artists"], "labels": s["labels"],
           "testDays": int(test["mean"]["days"]), "testRange": "2025년 10~12월 KSPO DOME",
           "methods": [{"key": k, "label": v, "hits": round(float(test[k]["dayHits"]), 2), "flowErr": round(float(test[k]["flow"])) if test[k]["flow"] else None} for k, v in LABEL.items() if k in test],
           "rolling": {"days": n, "tuned": round(sum(float(r["hits"]) for r in roll) / n, 2), "mean": round(sum(float(r["meanHits"]) for r in roll) / n, 2)}}
    write_json("tuning.json", out)
    return out


if __name__ == "__main__":
    print(json.dumps(build(), ensure_ascii=False))
