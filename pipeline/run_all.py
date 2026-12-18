"""전체 재생성: python run_all.py  (원자료 RAW_ROOT, 키는 ../.env.local). --fetch 로 외부 자료를 다시 받는다."""
import sys, subprocess, shutil
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE)); sys.path.insert(0, str(HERE / "steps"))
if "--fetch" in sys.argv:
    for f in ("permits.json", "trains.json", "stations.json"):
        (HERE / "cache" / f).unlink(missing_ok=True)
if not (HERE / "cache" / "trains.json").exists():
    subprocess.run([sys.executable, str(HERE / "steps" / "fetch_trains.py")], check=True, env={**__import__("os").environ, "PYTHONPATH": str(HERE)})
if not (HERE / "cache" / "stations.json").exists():
    subprocess.run([sys.executable, str(HERE / "steps" / "fetch_stations.py")], check=True, env={**__import__("os").environ, "PYTHONPATH": str(HERE)})
import core, encore, geo_shops, transit, routes, profile_prep, meta
from common import load_env, OUT
v = core.build(); print("core", [(b["population"], b["meanHits60"], b["meanHitsNaive"]) for b in v["byPopulation"]])
print("encore", encore.build())
polys, size, n = geo_shops.build_geo(); print("geo", n, size)
print("shops", geo_shops.build_shops(polys, load_env())[1])
print("transit", len(transit.build()))
print("routes", len(routes.build()["sets"]))
import midway
print("midway", midway.build())
print("profiles", len(profile_prep.build()[0]))
import age_levels
print("ageLevels", age_levels.build()[0])
meta.build()
dst = HERE.parent / "public" / "data"
if dst.parent.exists():
    dst.mkdir(exist_ok=True); (dst / "geo").mkdir(exist_ok=True)
    for f in OUT.glob("*.json"):
        if not f.name.startswith("_"): shutil.copy(f, dst / f.name)
    shutil.copy(OUT / "geo" / "dongs.geojson", dst / "geo" / "dongs.geojson")
    print("copied to public/data")
