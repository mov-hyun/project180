"""audience.json의 각 공연에 나이대별 관객 비중 등급(ageLevels)과 여성 관객 비율(femalePct)을 붙인다.
여성 비율은 이미 추정한 성별 쏠림(genderSkew)과 어긋나지 않는 범위에서 LLM이 5% 단위로 고른다(실측 아님).
이미 추정한 주 관객 나이대(ageBands)와 어긋나지 않게, 여섯 나이대마다 많음·보통·적음·거의 없음 가운데 하나를 LLM이 고른다.
비율 숫자가 아니라 등급이며 화면에는 'AI 추정'으로 표시한다. LLM이 실패하면 붙이지 않는다."""
import json
from concurrent.futures import ThreadPoolExecutor

from common import load_env, read_json, write_json
from profile_prep import llm

BANDS = ["10대", "20대", "30대", "40대", "50대", "60대 이상"]
LEVEL = {"많음": 3, "보통": 2, "적음": 1, "거의 없음": 0}
SYS = """너는 한국 대중음악 공연 관객을 분석하는 리서처다. 서울에서 열리는 단독 콘서트 현장 관객의 나이대 구성을 추론한다.
여섯 나이대(10대, 20대, 30대, 40대, 50대, 60대 이상)마다 관객 비중을 "많음|보통|적음|거의 없음" 중 하나로 답한다.
- 주어진 '주 관객 나이대'는 모두 "많음"으로 둔다. 그 밖의 나이대는 "많음"으로 두지 않는다.
- 가수의 데뷔 시기, 팬덤 연령, 장르를 근거로 보수적으로 추정한다.
한국어 JSON만 출력: {"ageLevels":{"10대":"..","20대":"..","30대":"..","40대":"..","50대":"..","60대 이상":".."}}"""


SYS_GENDER = """너는 한국 대중음악 공연 관객을 분석하는 리서처다. 서울에서 열리는 단독 콘서트 현장 관객 가운데 여성의 비율을 추론한다.
- 팬덤 구성, 예매자 성별 통계로 알려진 경향, 장르를 근거로 보수적으로 추정한다. 5 단위 정수로 답한다.
- 주어진 '성별 쏠림'과 어긋나지 않게: 여성 중심이면 60~95, 남성 중심이면 5~40, 고른 편이면 45~55.
JSON만 출력: {"femalePct": 정수}"""
RANGE = {"여성 중심": (60, 95), "남성 중심": (5, 40), "고른 편": (45, 55)}


def build():
    env = load_env()
    doc = read_json("audience.json")
    events = {e["id"]: e for e in read_json("events.json")["events"]}
    series, gseries = {}, {}
    for a in doc["items"]:
        e = events.get(a["eventId"])
        if e:
            series.setdefault((e["artist"], e.get("style") or e["genre"], tuple(a["inferred"]["ageBands"])), []).append(a)
            gseries.setdefault((e["artist"], e.get("style") or e["genre"], a["inferred"]["genderSkew"]), []).append(a)

    def ask_gender(key):
        artist, style, skew = key
        p = llm(env, SYS_GENDER, f"아티스트: {artist}\n장르: {style}\n성별 쏠림: {skew}", "gender")
        v = (p or {}).get("femalePct")
        if not isinstance(v, (int, float)) or skew not in RANGE:
            return key, None
        lo, hi = RANGE[skew]
        return key, int(min(hi, max(lo, round(v / 5) * 5)))

    def ask(key):
        artist, style, bands = key
        p = llm(env, SYS, f"아티스트: {artist}\n장르: {style}\n주 관객 나이대: {', '.join(bands)}", "agelevels")
        lv = (p or {}).get("ageLevels") or {}
        if any(lv.get(b) not in LEVEL for b in BANDS):
            return key, None
        out = [LEVEL[lv[b]] for b in BANDS]
        for i, b in enumerate(BANDS):   # 주 관객 나이대는 항상 가장 높게, 그 밖은 그보다 낮게
            out[i] = 3 if b in bands else min(out[i], 2)
        return key, out

    with ThreadPoolExecutor(6) as ex:
        res = dict(ex.map(ask, series))
        gres = dict(ex.map(ask_gender, gseries))
    for key, items in gseries.items():
        for a in items:
            a["inferred"].pop("femalePct", None)
            if gres[key] is not None:
                a["inferred"]["femalePct"] = gres[key]
    done = 0
    for key, items in series.items():
        for a in items:
            a["inferred"].pop("ageLevels", None)
            if res[key]:
                a["inferred"]["ageLevels"] = res[key]
                done += 1
    write_json("audience.json", doc)
    return done, {k[0]: (v, gres.get((k[0], k[1], series[k][0]["inferred"]["genderSkew"]))) for k, v in res.items()}


if __name__ == "__main__":
    n, res = build()
    print("ageLevels", n)
    for k, v in res.items():
        print(k, v)
