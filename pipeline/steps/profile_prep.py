"""audience.json · prep.json 생성.
- 관객 프로필(추론): 아티스트·장르·요일·시작 시각만 LLM에 준다. 2024 실측값은 주지 않는다(검증이 의미 있도록).
- 검증: 2024 회차는 생활이동 실측(공연 직후 60분 외국인 증가 비중)과 추론한 외국인 등급을 비교.
- 준비 키트: 추정매출(OA-22175) 최신 분기의 업종별 21~24시 매출 비중, 성별·연령대 매출 비중은 규칙 계산.
  체크리스트 문장만 LLM(사전 생성). LLM 실패 시 같은 수치로 규칙 문장."""
from __future__ import annotations
import csv, hashlib, json, time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from statistics import mean
import requests
from common import LLM_LOG, OUT, RAW_ROOT, load_env, mask, now_iso, read_json, write_json

PILOT = {"11710561": "방이1동", "11710562": "방이2동"}
VENUE_DONG = "11710566"
FOOD = {"한식음식점": "한식", "중식음식점": "중식", "일식음식점": "일식", "양식음식점": "양식", "제과점": "카페·디저트",
        "패스트푸드점": "패스트푸드", "치킨전문점": "치킨·호프", "분식전문점": "분식", "호프-간이주점": "주점", "커피-음료": "카페·디저트"}
AGE_COL = {"10대": "연령대_10_매출_금액", "20대": "연령대_20_매출_금액", "30대": "연령대_30_매출_금액",
           "40대": "연령대_40_매출_금액", "50대": "연령대_50_매출_금액", "60대 이상": "연령대_60_이상_매출_금액"}


def sales_stats():
    p = RAW_ROOT / "01_원자료/OA-22175_전체.csv"
    with p.open(encoding="cp949", newline="") as f:
        rows = [r for r in csv.DictReader(f) if r["행정동_코드"] in (*PILOT, VENUE_DONG) and r["서비스_업종_코드_명"] in FOOD]
    q = max(r["기준_년분기_코드"] for r in rows)
    rows = [r for r in rows if r["기준_년분기_코드"] == q]
    out = {}
    for dong in (*PILOT, VENUE_DONG):
        agg = defaultdict(lambda: defaultdict(float))
        for r in rows:
            if r["행정동_코드"] != dong:
                continue
            c = FOOD[r["서비스_업종_코드_명"]]
            for k in ("당월_매출_금액", "시간대_21~24_매출_금액", "남성_매출_금액", "여성_매출_금액", *AGE_COL.values()):
                agg[c][k] += float(r[k] or 0)
        cats = []
        for c, a in agg.items():
            tot = a["당월_매출_금액"]
            if tot <= 0:
                continue
            sexsum = (a["남성_매출_금액"] + a["여성_매출_금액"]) or 1
            agesum = sum(a[v] for v in AGE_COL.values()) or 1
            cats.append({"name": c, "sales": tot, "nightShare": round(a["시간대_21~24_매출_금액"] / tot, 3),
                         "femaleShare": round(a["여성_매출_금액"] / sexsum, 3),
                         "ageShare": {k: round(a[v] / agesum, 3) for k, v in AGE_COL.items()}})
        tot_all = sum(c["sales"] for c in cats) or 1
        night_all = sum(c["sales"] * c["nightShare"] for c in cats)
        out[dong] = {"quarter": q, "foodNightShare": round(night_all / tot_all, 3), "categories": cats}
    return out


def top_categories(stats, profile):
    bands = [b for b in profile.get("ageBands", []) if b in AGE_COL] or ["20대", "30대"]
    female = profile.get("genderSkew") == "여성 중심"
    male = profile.get("genderSkew") == "남성 중심"
    res = []
    for c in stats["categories"]:
        age = sum(c["ageShare"][b] for b in bands)
        sex = c["femaleShare"] if female else (1 - c["femaleShare"]) if male else 0.5
        score = c["nightShare"] * 2 + age * 0.6 + sex * 0.4   # 추천 순위용 결합 점수(예측값 아님)
        res.append((score, c, age))
    res.sort(key=lambda x: -x[0])
    return [{"name": c["name"], "nightShare": c["nightShare"], "audienceAgeShare": round(age, 3),
             "femaleShare": c["femaleShare"],
             "matchReason": f"21~24시 매출 비중 {c['nightShare'] * 100:.0f}% · {'·'.join(bands)} 매출 비중 {age * 100:.0f}%"}
            for _, c, age in res[:3]]


def llm(env, system, user, tag):
    key = env.get("OPENAI_API_KEY")
    model = env.get("OPENAI_MODEL", "gpt-6.1-terra")
    LLM_LOG.mkdir(parents=True, exist_ok=True)
    h = hashlib.sha1((model + system + user).encode()).hexdigest()[:16]
    cache = LLM_LOG / f"{tag}-{h}.json"
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))["parsed"]
    if not key:
        return None
    for attempt in range(3):
        try:
            r = requests.post("https://api.openai.com/v1/chat/completions", timeout=90,
                              headers={"Authorization": f"Bearer {key}"},
                              json={"model": model, "response_format": {"type": "json_object"},
                                    "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]})
            d = r.json()
            parsed = json.loads(d["choices"][0]["message"]["content"])
            cache.write_text(json.dumps({"model": model, "system": system, "user": user, "parsed": parsed},
                                        ensure_ascii=False, indent=1), encoding="utf-8")
            return parsed
        except Exception as ex:
            print("llm retry", tag, mask(str(ex), env)[:160]); time.sleep(2)
    return None


SYS_PROFILE = """너는 한국 대중음악 공연 관객을 분석하는 리서처다. 주어진 공연 정보(아티스트, 장르, 공연장, 요일, 시작 시각)만으로
현장 관객층을 추론한다. 모르는 것은 보수적으로 추정하고 confidence를 낮춘다. 한국어 JSON만 출력한다.
스키마: {"genderSkew":"여성 중심|남성 중심|고른 편","ageBands":["10대|20대|30대|40대|50대|60대 이상" 중 1~3개],
"foreignLevel":"높음|보통|낮음"(현장 관객 중 해외 방문 관객 비중이 높음: 약 40% 이상, 보통: 15~40%, 낮음: 15% 미만),
"companion":"동반 형태 한 구절","tasteKeywords":["소비 취향 키워드 3~5개, 각 8자 이내"],
"rationale":"근거 2문장. 팬덤 구성·활동 지역·공연 성격 등. 추론임을 밝힐 것","confidence":"높음|보통|낮음"}"""

SYS_SPORT = SYS_PROFILE.replace("한국 대중음악 공연 관객을 분석하는 리서처다. 주어진 공연 정보(아티스트, 장르, 공연장, 요일, 시작 시각)만으로",
                                "한국 프로스포츠 관중을 분석하는 리서처다. 주어진 경기 정보(홈팀, 종목, 경기장, 요일, 시작 시각)만으로")

SYS_PREP = """너는 방이동 먹자골목에서 20년 장사한 선배 사장님이다. 후배 식당 사장님에게 공연 날 밤 장사 준비를 한마디씩 일러 준다.
규칙:
- 누구나 한 번에 알아듣는 쉬운 입말. 모두 '~하세요' 또는 '~두세요'로 끝낸다. 한 문장에 행동 하나.
- 보고서 말투 금지: 점검, 검토, 배치, 동선, 재고, 회차, 유입, 권역, 타깃, 대응, 확보, 운영 같은 낱말을 쓰지 않는다.
- 시각·날짜·횟수·개수 같은 숫자는 쓰지 않는다(화면이 따로 보여 준다). '공연 끝나기 전', '손님 몰리기 전' 같은 말은 된다.
- 주어진 관객층(성별·나이·누구와 오는지)과 추천 업종에 맞는 구체적 행동을 쓴다. 관객은 막차 시간에 쫓겨 오래 못 머문다.
- 매출이나 손님 수를 약속하지 않는다. 새 통계를 지어내지 않는다.
- 국밥집이든 카페든 어느 가게나 그대로 따라 할 수 있게 쓴다. 치킨·초밥 같은 특정 음식 이름과 업종 이름을 쓰지 않는다.
- 네 문장은 서로 다른 주제로: 메뉴 내는 법, 자리, 포장, 계산 가운데서 고른다. 신분증 확인 같은 당연한 법규 안내는 빼라.
좋은 예: "빨리 나오는 2인 세트를 메뉴판 맨 위에 두세요" / "포장 용기와 봉투를 미리 꺼내 두세요" / "막차에 쫓기는 손님이 많으니 계산을 먼저 받으세요" / "혼자 온 손님이 앉을 자리를 비워 두세요"
한국어 JSON만 출력: {"checklist":["서로 다른 행동 4개. 각 15~30자"],
"foreignTip":"외국인 관객을 위한 준비 한 문장(~하세요). 외국인 비중이 낮음이면 빈 문자열"}"""


def fallback_profile():
    return {"genderSkew": "고른 편", "ageBands": ["20대", "30대"], "foreignLevel": "보통", "companion": "친구 2~3인",
            "tasteKeywords": ["간단한 식사", "포장"], "rationale": "GPT 미생성: 규칙 기반 기본값입니다.", "confidence": "낮음"}


def level_of(share):
    return None if share is None else "높음" if share >= 0.4 else "보통" if share >= 0.15 else "낮음"


def build():
    env = load_env()
    events = read_json("events.json")["events"]
    fc = {f["eventId"]: f for f in read_json("forecasts.json")["forecasts"]}
    measured = json.loads((OUT / "_measured.json").read_text(encoding="utf-8"))
    stats = sales_stats()
    series = defaultdict(list)
    for e in events:
        series[(e["venue"], e["artist"], e["kind"])].append(e)

    def do_profile(item):
        (venue, artist, kind), evs = item
        runs = ", ".join(f"{e['date'][5:]}({e['weekday']}) {e['start']}" for e in evs)
        user = f"아티스트: {artist}\n공연명: {evs[0]['title']}\n장르: {evs[0]['genre']}\n공연장: {venue} (서울)\n회차: {runs}"
        if evs[0].get("type") == "baseball":   # 경기일은 회차가 많아 앞의 5경기만 보여 준다
            runs = ", ".join(f"{e['date'][5:]}({e['weekday']}) {e['start']}" for e in evs[:5])
            user = f"홈팀: {artist}\n종목: 프로야구(KBO) 정규시즌 홈경기\n경기장: {venue} (서울)\n경기 예: {runs}"
            return (venue, artist, kind), llm(env, SYS_SPORT, user, "profile") or fallback_profile()
        p = llm(env, SYS_PROFILE, user, "profile") or fallback_profile()
        return (venue, artist, kind), p

    with ThreadPoolExecutor(6) as ex:
        profiles = dict(ex.map(do_profile, series.items()))

    audience, prep_jobs = [], []
    for key, evs in series.items():
        prof = profiles[key]
        for e in evs:
            m = measured.get(e["id"])
            check = None
            if m:
                lv = level_of(m["foreignShareOfIncrease"])
                if lv:
                    check = {"measuredForeignLevel": lv, "foreignLevelMatched": lv == prof.get("foreignLevel"),
                             "note": "생활이동 대리 검증: 공연 직후 60분 소재동 출발 이동 증가분 중 외국인 비중"}
            audience.append({"eventId": e["id"], "measured": m, "inferred": prof, "check": check})
        if evs[0]["venue"] == "KSPO DOME":
            for dong in PILOT:
                prep_jobs.append((key, dong))

    def do_prep(job):
        key, dong = job
        prof, evs = profiles[key], series[key]
        cats = top_categories(stats[dong], prof)
        f = fc[evs[0]["id"]]
        sc = next((p for p in f["predicted"] if p["dong"] == dong), None)
        flow = (f"평소 {sc['usual']:.0f}건 → 공연일 {sc['usual'] + sc['value']:.0f}건(통신 데이터 추정 이동, 손님 수 아님)" if sc else "상위 5곳 밖")
        user = (f"동네: {PILOT[dong]} (KSPO DOME 공연 관객이 귀갓길에 지나는 골목)\n공연: {evs[0]['artist']}\n"
                f"예보: 공연이 끝난 뒤 첫 한 시간, 이 동네 도착 {flow}\n"
                f"추정 관객층: {prof['genderSkew']}, {'·'.join(prof['ageBands'])}, 외국인 비중 {prof['foreignLevel']}, {prof['companion']}\n"
                f"이 동네 음식점 매출 중 밤 9~12시 비중: {stats[dong]['foodNightShare'] * 100:.0f}%\n"
                f"추천 업종(매출 자료 기준): " + "; ".join(f"{c['name']}({c['matchReason']})" for c in cats))
        out = llm(env, SYS_PREP, user, "prep")
        if not out or not out.get("checklist"):
            out = {"checklist": ["빨리 나오는 2인 세트를 메뉴판 맨 위에 두세요", "포장 용기와 봉투를 미리 꺼내 두세요",
                                 "막차에 쫓기는 손님이 많으니 계산을 먼저 받으세요", "혼자 온 손님이 앉을 자리를 비워 두세요"],
                   "foreignTip": "영문 메뉴판 한 장과 간편결제 안내를 준비하세요." if prof["foreignLevel"] != "낮음" else ""}
        return [{"eventId": e["id"], "dong": dong, "dongName": PILOT[dong], "topCategories": cats,
                 "checklist": [str(x)[:40] for x in out["checklist"][:6]], "foreignTip": out.get("foreignTip", ""),
                 "source": f"서울시 상권분석서비스 추정매출-행정동(OA-22175) {stats[dong]['quarter'][:4]}년 {stats[dong]['quarter'][4]}분기"}
                for e in evs]

    with ThreadPoolExecutor(6) as ex:
        prep = [x for chunk in ex.map(do_prep, prep_jobs) for x in chunk]

    past_checks = [a["check"]["foreignLevelMatched"] for a in audience if a["check"]]
    write_json("audience.json", {"generatedAt": now_iso(), "model": env.get("OPENAI_MODEL", "gpt-6.1-terra"),
                                 "checkSummary": {"checked": len(past_checks), "matched": sum(past_checks)},
                                 "items": audience})
    write_json("prep.json", {
        "generatedAt": now_iso(),
        "dongStats": {d: {"dongName": PILOT.get(d, "오륜동"), "quarter": s["quarter"], "foodNightShare": s["foodNightShare"],
                          "categories": [{k: c[k] for k in ("name", "nightShare", "femaleShare")} for c in s["categories"]]}
                      for d, s in stats.items()},
        "items": prep})
    return profiles, past_checks


if __name__ == "__main__":
    profiles, checks = build()
    for k, p in profiles.items():
        print(k[1], k[2], "|", p["genderSkew"], p["ageBands"], "외국인", p["foreignLevel"], p["confidence"], "|", p["tasteKeywords"])
    print("외국인 등급 검증:", sum(checks), "/", len(checks))
    d = read_json("prep.json")
    print({k: (v["dongName"], v["foodNightShare"]) for k, v in d["dongStats"].items()})
    print(d["items"][0])
