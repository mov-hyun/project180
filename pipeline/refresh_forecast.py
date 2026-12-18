"""예보 관련 산출물만 다시 만든다(공연장 근처 가게·막차·지도 경계는 건드리지 않는다).
순서: 예보 → 관객층 라벨(새 가수) → 예보(라벨 반영) → 앵콜 → 경로 → 길목 역 가게 → 준비 키트 → 학습 모델 비교 → 출처."""
import shutil, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE)); sys.path.insert(0, str(HERE / "steps"))
import core, encore, routes, profile_prep, age_levels, meta
from common import OUT

core.build(); encore.build()
print("profiles", len(profile_prep.build()[0])); print("ageLevels", age_levels.build()[0])
v = core.build(); print("encore", encore.build())
print(v["label"], "| 채택:", v["methodLabel"])
for m in v["methods"]:
    print(" 방식", m)
for x in v["segments"]:
    print(" 구간", x["label"], x["days"], x["meanHits60"], x["meanHitsNaive"], x["winTieLoss"])
print("routes", len(routes.build()["sets"]))
import midway   # 길목 역 가게의 '지나가는 이동'은 경로 예보를 따라가므로 경로 뒤에 다시 만든다
print("midway", midway.build())
print("profiles", len(profile_prep.build()[0])); print("ageLevels", age_levels.build()[0])
try:
    import ml
    ml.build(); print("ml ok")
except Exception as ex:   # 학습 모델 비교는 참고 자료라 실패해도 예보는 그대로 쓴다
    print("ml skipped:", type(ex).__name__, str(ex)[:200])
meta.build()
dst = HERE.parent / "public" / "data"
for name in ("events.json", "forecasts.json", "audience.json", "prep.json", "routes.json", "meta.json", "shops.json"):
    shutil.copy(OUT / name, dst / name)
# 화면에는 비교 요약만 싣는다(행사일별 예측값은 싣지 않는다)
import json
summary = {}
if (OUT / "_ml.json").exists():
    m = json.loads((OUT / "_ml.json").read_text())
    summary = {"nPast": m["nPast"], "nEval": m["nEval"], "library": m.get("library"), "features": len(m.get("features", [])),
               "methods": m["methods"], "importance": m["importance"][:8], "attendance": m["attendance"]}
try:
    import weather_check
    summary["weather"] = weather_check.build()
except Exception as ex:
    print("weather check skipped:", type(ex).__name__)
(dst / "ml.json").write_text(json.dumps(summary, ensure_ascii=False))
print("copied")
