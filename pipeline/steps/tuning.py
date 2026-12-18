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
    # 종료 시각(앵콜 포함)과 권역을 따로 학습한 시험(curtain 폴더): time_test.csv · district_test.csv · clocks.csv
    cur = SRC.parent / "curtain"
    if (cur / "time_test.csv").exists():
        rc = lambda n: list(csv.DictReader(open(cur / n, encoding="utf-8-sig")))
        avg = lambda rows, k: sum(float(r[k]) for r in rows) / len(rows)
        tt, dt, clocks = rc("time_test.csv"), rc("district_test.csv"), rc("clocks.csv")
        tl = {"scheduled": "공지된 종료 시각 그대로", "plus30": "공지 종료 + 30분", "optuna": "학습 모델(Optuna 80회)"}
        dl = {"scheduled_mean": "공연장 과거 평균", "two_stage": "종료 시각 모델 + 권역 모델"}
        out["curtain"] = {
            "clocks": len(clocks), "withEncore": sum(1 for r in clocks if r["encore"] == "명시"),
            "time": [{"key": k, "label": v, "n": len(rows), "mae": round(avg(rows, "error"), 1), "hourHit": sum(int(r["hourHit"]) for r in rows)}
                     for k, v in tl.items() for rows in [[r for r in tt if r["method"] == k]] if rows],
            "area": [{"key": k, "label": v, "n": len(rows), "hits": round(avg(rows, "hits"), 2), "flowErr": round(avg(rows, "flowError"))}
                     for k, v in dl.items() for rows in [[r for r in dt if r["method"] == k]] if rows]}
    write_json("tuning.json", out)
    return out


if __name__ == "__main__":
    print(json.dumps(build(), ensure_ascii=False))
