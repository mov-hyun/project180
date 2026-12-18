"""공통 설정·유틸. 원자료는 저장소 밖(RAW_ROOT)에 있고 커밋하지 않는다."""
from __future__ import annotations
import csv, json, math, os
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
OUT = HERE / "out"
CACHE = HERE / "cache"
RAW_ROOT = Path(os.environ.get(
    "RAW_ROOT",
    "/Users/hyun/workspace/61_projects/2026/도봉학 연구소 지역학 연구 논문 공모/논문연구"))
RESEARCH = Path(os.environ.get(
    "RESEARCH_DIR", str(REPO.parent / "codex-work" / "research")))
LLM_LOG = Path(os.environ.get("LLM_LOG_DIR", str(REPO.parent / "codex-work" / "llm_log")))

VENUES = {
    "KSPO": {"name": "KSPO DOME", "dong": "11710566", "slug": "kspo", "lat": 37.5194, "lng": 127.1273},
    "GOCHEOK": {"name": "고척스카이돔", "dong": "11530720", "slug": "gocheok", "lat": 37.4982, "lng": 126.8671},
}
WEEKDAYS = "월화수목금토일"
DEFAULT_DURATION = 150
KST = timezone(timedelta(hours=9))


def now_iso() -> str:
    return datetime.now(KST).isoformat(timespec="seconds")


def load_env() -> dict:
    env = {}
    p = REPO / ".env.local"
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip()
    for k in ("SEOUL_API_KEY", "KOPIS_API_KEY", "OPENAI_API_KEY", "OPENAI_MODEL"):
        if os.environ.get(k):
            env[k] = os.environ[k]
    return env


def mask(text: str, env: dict | None = None) -> str:
    env = env or load_env()
    for k in ("SEOUL_API_KEY", "KOPIS_API_KEY", "OPENAI_API_KEY"):
        v = env.get(k)
        if v:
            text = text.replace(v, f"***{k}***")
    return text


def fix_extended(obj):
    """가상 상점 시드: 연장 마감이 평소 마감보다 늦지 않으면 평소 마감 + 60분으로 고친다(연장이 아닌 연장영업 방지)."""
    mins = lambda s: int(s[:2]) * 60 + int(s[3:])
    for s in (obj.get("items") or []) if isinstance(obj, dict) else []:
        seed = s.get("seed") if isinstance(s, dict) else None
        if seed and seed.get("extendedUntil") and s.get("closesAt") and mins(seed["extendedUntil"]) <= mins(s["closesAt"]):
            m = mins(s["closesAt"]) + 60
            seed["extendedUntil"] = f"{m // 60:02d}:{m % 60:02d}"
    return obj


def write_json(name: str, obj) -> Path:
    p = OUT / name
    p.parent.mkdir(parents=True, exist_ok=True)
    if name.startswith("shops"):
        fix_extended(obj)
    p.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return p


def read_json(name: str):
    return json.loads((OUT / name).read_text(encoding="utf-8"))


def read_csv(path: Path, encoding="utf-8-sig"):
    with path.open(encoding=encoding, newline="") as f:
        return list(csv.DictReader(f))


def shift(date: str, days: int) -> str:
    return (datetime.strptime(date, "%Y%m%d") + timedelta(days=days)).strftime("%Y%m%d")


def hhmm(minutes: int) -> str:
    return f"{(minutes // 60) % 24:02d}:{minutes % 60:02d}"


@lru_cache(None)
def dong_names() -> dict:
    """8자리 행정동 코드 → (동 이름, 구 이름). 출처: vuski/admdongkor ver20261001."""
    g = json.loads((CACHE / "hjd.geojson").read_text(encoding="utf-8"))
    out = {}
    for f in g["features"]:
        p = f["properties"]
        code = p["adm_cd2"][:8]
        out[code] = (p["adm_nm"].split()[-1], p.get("sggnm", ""))
    return out


def day_path(date: str) -> Path:
    """논문 연구 때 추출한 날짜가 먼저, 없으면 대회 중 추가로 받은 날짜(cache/od_extra)."""
    p = RAW_ROOT / f"03_데이터/filtered/od_relevant_{date}.csv"
    return p if p.exists() else CACHE / "od_extra" / f"od_relevant_{date}.csv"


def has_day(date: str) -> bool:
    return day_path(date).exists()


@lru_cache(None)
def load_day(date: str, origin: str):
    """하루치 추출 생활이동에서 origin 출발분만.
    반환: {hour: {"dom": Counter(서울 도착동), "all": Counter(서울 도착동),
                  "div": Counter(구분별 전체 도착, 서울 밖 포함)}}"""
    p = day_path(date)
    res = defaultdict(lambda: {"dom": Counter(), "all": Counter(), "div": Counter()})
    if not p.exists():
        return res
    with p.open(encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if r["o_admdong_cd"] != origin:
                continue
            d = r["d_admdong_cd"]
            if d == origin:
                continue
            h = int(r["st_time_cd"][:2])
            c = float(r["cnt"])
            div = r["in_forn_div_nm"]
            res[h]["div"][div] += c
            if d.startswith("11"):
                res[h]["all"][d] += c
                if div == "내국인":
                    res[h]["dom"][d] += c
    return res


def window(date: str, origin: str, hour: int, key: str) -> Counter:
    """날짜 경계를 넘는 시각(24시 이상)은 다음 날 파일에서 읽는다."""
    return load_day(shift(date, hour // 24), origin)[hour % 24][key]


def top5(d: dict) -> list:
    return sorted((k for k in d if d[k] > 0), key=lambda k: (-d[k], k))[:5]


def anchor_hour(start: str, duration: int) -> int:
    h, m = map(int, start.split(":"))
    return math.ceil((h * 60 + m + duration) / 60)
