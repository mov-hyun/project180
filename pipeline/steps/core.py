"""events.json · forecasts.json · audience_measured(중간) 생성.
방법: 검토자료/예보_기준선_점검.py 와 동일(공연 7일 전보다 앞선 같은 요일 비교일의 동별 중앙값을 빼고,
그 공연 7일 전보다 앞선 '다른 공연군' 회차의 평균 증가분으로 상위 5개 동을 고른다)."""
from __future__ import annotations
import csv, json, re
from statistics import mean, median
from collections import Counter
from common import (CACHE, OUT, RAW_ROOT, RESEARCH, VENUES, WEEKDAYS, DEFAULT_DURATION, anchor_hour, dong_names,
                    day_path, has_day, hhmm, now_iso, shift, top5, window, write_json, read_csv)

OFFSETS = [-1, 0, 1, 2, 3]
# 가수별 세부 장르(공연 카드에 붙이는 한 단어). 목록에 없는 가수는 붙이지 않는다
STYLE = {"DAY6": "밴드", "CNBLUE": "밴드", "THE BOYZ": "아이돌", "Stray Kids": "아이돌", "NCT WISH": "아이돌", "IVE": "아이돌",
         "ENHYPEN": "아이돌", "NCT DREAM": "아이돌", "PLAVE": "버추얼 아이돌", "KATSEYE": "글로벌 팝", "성시경": "발라드",
         "태연": "팝·발라드", "IU": "팝·발라드", "윤하": "록·발라드", "BAEKHYUN": "R&B", "에픽하이": "힙합", "후지이 카제": "J-POP",
         # 본선에서 추가로 모은 지난 공연의 가수
         "10CM": "밴드", "영탁": "트로트", "이찬원": "트로트", "나훈아": "트로트", "조용필": "록", "SG워너비": "발라드",
         "TOMORROW X TOGETHER": "아이돌", "HIGHLIGHT": "아이돌", "(여자)아이들": "아이돌", "찰리 푸스": "해외 팝", "임영웅": "트로트"}
DIVS = ["내국인", "단기외국인", "장기외국인"]
# 2023~2026 공휴일·대체공휴일(토·일과 겹치지 않는 날 포함). 추가로 모은 행사일 가운데 공휴일은 뺀다
HOLIDAYS = set("""20230101 20230121 20230122 20230123 20230124 20230301 20230505 20230527 20230529 20230606 20230815 20230928 20230929 20230930 20231002 20231003 20231009 20231225
20240101 20240209 20240210 20240211 20240212 20240301 20240410 20240505 20240506 20240515 20240606 20240815 20240916 20240917 20240918 20241001 20241003 20241009 20241225
20250101 20250127 20250128 20250129 20250130 20250301 20250303 20250505 20250506 20250603 20250606 20250815 20251003 20251005 20251006 20251007 20251008 20251009 20251225
20260101 20260216 20260217 20260218 20260301 20260302 20260505 20260524 20260525 20260603 20260606 20260815 20260817 20260924 20260925 20260926 20261003 20261005 20261009 20261225""".split())


def r1(x):
    return round(float(x), 1)


def delta_window(date, origin, controls, hour, width, key):
    """[hour, hour+width) 합계의 공연일 − 비교일 중앙값 (도착동별)."""
    def tot(d):
        c = Counter()
        for h in range(hour, hour + width):
            c.update(window(d, origin, h, key))
        return c
    act = tot(date)
    refs = [tot(d) for d in controls]
    keys = set(act).union(*refs) if refs else set(act)
    usual = {k: median([v[k] for v in refs]) for k in keys} if refs else {}
    return {k: act[k] - usual.get(k, 0) for k in keys}, usual


def load_past():
    """논문 연구 때 고른 16일 + 대회 중 추가로 모은 공연일·경기일(cache/od_extra/events_*.csv)."""
    rows = [dict(r, kind="concert", orig=True) for r in read_csv(RAW_ROOT / "02_연구설계/events.csv")]
    seen = {(r["venue"], r["date"]) for r in rows}
    for name in ("events_concert.csv", "events_baseball.csv"):
        p = CACHE / "od_extra" / name
        if not p.exists():
            continue
        for r in read_csv(p):
            if (r["venue"], r["date"]) in seen or r["venue"] not in VENUES or not re.fullmatch(r"\d{2}:\d{2}", r.get("start") or ""):
                continue
            seen.add((r["venue"], r["date"]))
            rows.append(dict(r, orig=False))
    out = []
    for r in sorted(rows, key=lambda r: (r["venue"], r["date"])):
        v = VENUES[r["venue"]]
        assumed = not (r["duration_min"] or "").strip()
        dur = int(float(r["duration_min"])) if not assumed else DEFAULT_DURATION
        sh, sm = map(int, r["start"].split(":"))
        cutoff = shift(r["date"], -7)
        controls = [d for d in r["controls"].split(";") if d and d < cutoff and has_day(d)]
        if not has_day(r["date"]) or (not r["orig"] and len(controls) < 2):
            continue
        if not r["orig"] and r["date"] in HOLIDAYS:   # 공휴일은 같은 요일 비교일과 조건이 달라 증가분을 믿기 어렵다
            continue
        kind = r.get("kind") or "concert"
        att = (r.get("attendance") or "").replace(",", "").strip()
        out.append({
            "id": f"{v['slug']}-{r['date']}-{r['start'].replace(':', '')}",
            "venueKey": r["venue"], "group": r["group"], "rawDate": r["date"], "cutoff": cutoff,
            "controls": controls, "kind": kind, "orig": r["orig"],
            "artist": "키움 히어로즈" if kind == "baseball" else r["group"],
            "attendance": int(float(att)) if re.fullmatch(r"\d+(\.\d+)?", att) else None, "memo": (r.get("note") or "").strip(),
            "start": r["start"], "durationMin": dur, "endAssumed": assumed,
            "endMin": sh * 60 + sm + dur, "anchor": anchor_hour(r["start"], dur),
            "source": r["source"], "weekdayIdx": int(r["weekday"]),
        })
    return out


def analyse(e):
    """회차 하나의 시간대별 증가분(내국인/전체), 평소 패턴, 구분별 이동."""
    origin = VENUES[e["venueKey"]]["dong"]
    # 공지된 종료 시각과 실제로 관객이 빠져나간 시각은 자주 어긋난다(앵콜, 경기 길이). 공지 기준 한 시간과 그 앞뒤 한 시간 가운데
    # 공연장 동네를 떠나는 이동이 가장 많이 늘어난 한 시간을 '몰린 한 시간'으로 삼아 그 시간에 맞춘다. 공지 기준 값은 strict에 남긴다.
    sched = {o: delta_window(e["rawDate"], origin, e["controls"], e["anchor"] + o, 1, "dom") for o in (-1, 0, 1)}
    e["strict"] = {"dom": sched[0][0], "usual": sched[0][1]}
    e["anchorSched"] = e["anchor"]
    e["peak"] = max((-1, 0, 1), key=lambda o: (sum(sched[o][0].values()), -abs(o)))
    e["anchor"] += e["peak"]
    e["delta"] = {"dom": {}, "all": {}}
    e["usual_off"] = {}
    # 자정을 넘는 시간대는 다음 날 파일이 있어야 한다. 없으면 그 시간대는 평균에서 뺀다.
    e["avail"] = {off: has_day(shift(e["rawDate"], (e["anchor"] + off) // 24)) for off in OFFSETS}
    e["lateOk"] = has_day(shift(e["rawDate"], (e["anchor"] + 2) // 24))
    for key in ("dom", "all"):
        for off in OFFSETS:
            d, usual = delta_window(e["rawDate"], origin, e["controls"], e["anchor"] + off, 1, key)
            e["delta"][key][off] = d
            if key == "dom":
                e["usual_off"][off] = usual
                if off == 0:
                    e["usual"] = usual
    e["delta_late"] = {key: delta_window(e["rawDate"], origin, e["controls"], e["anchor"] + 1, 2, key)[0]
                       for key in ("dom", "all")}
    act = window(e["rawDate"], origin, e["anchor"], "div")
    refs = [window(d, origin, e["anchor"], "div") for d in e["controls"]]
    e["div"] = {k: {"event": r1(act[k]), "control": r1(median([v[k] for v in refs]) if refs else 0)} for k in DIVS}
    return e


def predict_from(train, key="dom", which="delta", off=0, weights=None):
    """학습 회차들의 (가중) 평균 증가분 — 동별. weights가 없으면 단순 평균."""
    rows = [(t, w) for t, w in zip(train, weights or [1.0] * len(train))
            if w > 0 and (t["avail"][off] if which == "delta" else t["lateOk"])]
    if not rows:
        return {}
    src = [((t[which][key][off] if which == "delta" else t[which][key]), w) for t, w in rows]
    keys = set().union(*[x for x, _ in src])
    tot = sum(w for _, w in src)
    return {k: sum(x.get(k, 0) * w for x, w in src) / tot for k in keys}


def mean_usual(train, off=0, weights=None):
    """학습 회차들의 '평소(비교일 중앙값)' (가중) 평균 — 동별."""
    rows = [(t["usual_off"][off], w) for t, w in zip(train, weights or [1.0] * len(train)) if w > 0 and t["avail"][off]]
    if not rows:
        return {}
    keys = set().union(*[x for x, _ in rows])
    tot = sum(w for _, w in rows)
    return {k: sum(x.get(k, 0) * w for x, w in rows) / tot for k in keys}


# ── 관객층이 비슷한 과거 행사에 가중치를 주는 방식 ──
FAMILY = {"아이돌": "아이돌", "버추얼 아이돌": "아이돌", "글로벌 팝": "아이돌", "밴드": "밴드·록", "록·발라드": "밴드·록", "록": "밴드·록",
          "발라드": "발라드·팝", "팝·발라드": "발라드·팝", "R&B": "발라드·팝", "힙합": "힙합", "J-POP": "해외 팝", "해외 팝": "해외 팝",
          "트로트": "트로트", "프로야구": "프로야구"}


def audience_attrs():
    """가수 → 관객층 추정(성별 쏠림·주 나이대). profile_prep이 만든 audience.json이 있을 때만."""
    p, q = OUT / "audience.json", OUT / "events.json"
    if not (p.exists() and q.exists()):
        return {}
    artist = {e["id"]: e["artist"] for e in json.loads(q.read_text(encoding="utf-8"))["events"]}
    out = {}
    for a in json.loads(p.read_text(encoding="utf-8"))["items"]:
        if a["eventId"] in artist:
            out.setdefault(artist[a["eventId"]], a["inferred"])
    return out


def attrs_of(artist, kind, weekday_idx, aud):
    a = aud.get(artist) or {}
    return {"artist": artist, "kind": kind, "style": FAMILY.get(STYLE.get(artist, "프로야구" if kind == "baseball" else "")),
            "gender": a.get("genderSkew"), "ages": set(a.get("ageBands") or []), "weekend": weekday_idx >= 5}


def sim(a, b):
    """과거 행사 b가 예보 대상 a와 얼마나 비슷한가(가중치). 종류가 다르면 0."""
    if a["kind"] != b["kind"]:
        return 0.0
    if a["artist"] == b["artist"]:
        s = 4.0
    else:
        s = 0.5
        if a["gender"] and a["gender"] == b["gender"]:
            s += 1
        if a["ages"] and b["ages"]:
            s += len(a["ages"] & b["ages"]) / len(a["ages"] | b["ages"])
        if a["style"] and a["style"] == b["style"]:
            s += 1
    return s * (1.3 if a["weekend"] == b["weekend"] else 1.0)


def weights_for(method, target, train):
    return [sim(target, t["attrs"]) if method == "similar" else (1.0 if t["kind"] == target["kind"] else 0.0) for t in train]


def wquant(pairs, q):
    """가중 분위수. pairs = [(값, 가중치)]"""
    pairs = sorted((v, w) for v, w in pairs if w > 0)
    if not pairs:
        return 0
    tot = sum(w for _, w in pairs)
    acc = 0
    for v, w in pairs:
        acc += w
        if acc >= q * tot:
            return v
    return pairs[-1][0]


def scores(pred_or_actual: dict, picks: list, fshare: dict, usual: dict | None = None):
    names = dong_names()
    total = sum(v for v in pred_or_actual.values() if v > 0) or 1
    mx = max((pred_or_actual[k] for k in picks), default=0) or 1
    out = []
    for i, k in enumerate(picks, 1):
        v = pred_or_actual[k]
        ratio = v / mx
        nm, gu = names.get(k, (k, ""))
        item = {"dong": k, "name": nm, "gu": gu, "rank": i, "value": r1(v),
                "level": "상" if ratio >= 0.6 else "중" if ratio >= 0.3 else "하"}
        if usual is not None:
            item["usual"] = r1(usual.get(k, 0))
            item["share"] = round(max(v, 0) / total, 3)
        if fshare.get(k) is not None:
            item["foreignShare"] = round(fshare[k], 2)
        out.append(item)
    return out


def foreign_share(d_all: dict, d_dom: dict):
    out = {}
    for k, a in d_all.items():
        if a > 0:
            s = (a - d_dom.get(k, 0)) / a
            out[k] = s if 0 <= s <= 1 else None
    return out


def timeline(src_by_off: dict, dongs: list):
    return [{"dong": k, "hourly": [{"offset": o, "value": r1(src_by_off[o].get(k, 0))} for o in OFFSETS]} for k in dongs]


def hourly_all(src_by_off: dict, limit: int = 40):
    """시간대별(OFFSETS 순) 동별 증가분. 어느 한 시간이라도 +10건 이상인 동을 큰 순으로 limit개."""
    keys = set().union(*[src_by_off[o].keys() for o in OFFSETS])
    rows = {k: [round(src_by_off[o].get(k, 0)) for o in OFFSETS] for k in keys}
    top = sorted(rows, key=lambda k: -max(rows[k]))[:limit]
    return {k: rows[k] for k in top if max(rows[k]) >= 10}


def outflow(src_by_off: dict, usual_by_off: dict | None = None):
    return [{"offset": o, "value": r1(sum(src_by_off[o].values())),
             **({"usual": r1(sum(usual_by_off[o].values()))} if usual_by_off else {})} for o in OFFSETS]


def label(anchor):
    return f"{anchor % 24}~{(anchor + 1) % 24 or 24}시"


METHODS = ("venue", "similar")
METHOD_LABEL = {"venue": "공연장 평균", "similar": "같은 가수·비슷한 관객층 가중"}
KIND_LABEL = {"concert": "콘서트", "baseball": "프로야구"}


def train_for(e, past):
    """그 행사 7일 전보다 앞선, 같은 공연장·같은 종류의 다른 공연군(같은 가수라도 30일 넘게 앞선 공연은 포함)."""
    far = shift(e["rawDate"], -30)
    return [t for t in past if t["venueKey"] == e["venueKey"] and t["kind"] == e["kind"] and t["rawDate"] < e["cutoff"]
            and (t["group"] != e["group"] or t["rawDate"] < far)]


def out_total(d):
    return sum(d.values())


def basis_of(target, train, weights):
    """예보가 어느 과거 행사에 기대는지: 같은 가수 며칠, 비슷한 묶음 어느 팀 며칠."""
    rows = [(t, w) for t, w in zip(train, weights) if w > 0]
    groups = {}
    for t, w in rows:
        g = groups.setdefault(t["artist"], {"name": t["artist"], "days": 0, "w": 0.0})
        g["days"] += 1
        g["w"] += w
    top = sorted(groups.values(), key=lambda g: -g["w"])
    same = groups.get(target["artist"], {}).get("days", 0)
    return {"days": len(rows), "sameArtistDays": same,
            "groups": [{"name": g["name"], "days": g["days"], "weight": round(g["w"] / g["days"], 2)} for g in top[:6]],
            "groupCount": len(groups)}


def build():
    full_pred = {}
    past = [analyse(e) for e in load_past()]
    aud = audience_attrs()
    for e in past:
        e["attrs"] = attrs_of(e["artist"], e["kind"], e["weekdayIdx"], aud)
    names = dong_names()
    events, forecasts, measured = [], [], {}

    # 1) 후향 시험: 두 방식 모두 같은 조건(그 행사 이전 자료만)으로 채점한다
    val = {m: {"dom": [], "all": []} for m in METHODS}
    for e in past:
        e["train"] = train_for(e, past)
        if e["endAssumed"] or not e["train"]:
            continue
        v = VENUES[e["venueKey"]]
        for m in METHODS:
            w = weights_for(m, e["attrs"], e["train"])
            for key in ("dom", "all"):
                a0 = top5(e["delta"][key][0])
                pr = predict_from(e["train"], key, weights=w)
                p0 = top5(pr)
                if key == "dom":
                    n0 = top5(e["usual"])
                else:
                    _, usual_all = delta_window(e["rawDate"], v["dong"], e["controls"], e["anchor"], 1, "all")
                    n0 = top5(usual_all)
                late = None
                if e["lateOk"]:
                    pl = top5(predict_from(e["train"], key, "delta_late", weights=w))
                    late = len(set(pl) & set(top5(e["delta_late"][key])))
                s0 = top5(e["strict"]["dom"])   # 공지된 종료 시각 그대로 채점했을 때
                val[m][key].append({"id": e["id"], "h": len(set(p0) & set(a0)), "n": len(set(n0) & set(a0)), "late": late,
                                    "sh": len(set(p0) & set(s0)), "sn": len(set(top5(e["strict"]["usual"])) & set(s0)),
                                    "err": abs(out_total(pr) - out_total(e["delta"][key][0])),
                                    # 상인이 읽는 숫자: 실제로 많이 늘어난 10개 동에서 예보와 실제의 차이(건)
                                    "derr": mean(abs(pr.get(k, 0) - e["delta"][key][0][k]) for k in sorted(e["delta"][key][0], key=lambda k: -e["delta"][key][0][k])[:10]),
                                    "seg": (e["venueKey"], e["kind"]), "orig": e["orig"] and e["venueKey"] == "KSPO"})

    def summary(rows, name):
        w = sum(r["h"] > r["n"] for r in rows); t = sum(r["h"] == r["n"] for r in rows); l = sum(r["h"] < r["n"] for r in rows)
        lates = [r["late"] for r in rows if r["late"] is not None]
        return {"population": name, "meanHits60": round(mean(r["h"] for r in rows), 2),
                "meanHitsNaive": round(mean(r["n"] for r in rows), 2),
                "meanHits60to180": round(mean(lates), 2) if lates else None, "winTieLoss": [w, t, l],
                "meanAbsOutflowError": round(mean(r["err"] for r in rows)), "meanAbsDongError": round(mean(r["derr"] for r in rows), 1),
                "days": [{"eventId": r["id"], "hits": r["h"], "naive": r["n"]} for r in rows]}

    score = {m: summary(val[m]["dom"], "domestic") for m in METHODS}
    # 상인이 쓰는 것은 '어느 동네에 몇 건'이다. 적중이 같거나 더 높고, 동네별 오차가 2% 넘게 커지지 않을 때만 가수별 방식을 쓴다
    adopted = "similar" if (score["similar"]["meanHits60"] >= score["venue"]["meanHits60"]
                            and score["similar"]["meanAbsDongError"] <= score["venue"]["meanAbsDongError"] * 1.02) else "venue"
    rows = val[adopted]["dom"]
    segs = []
    for seg in sorted({r["seg"] for r in rows}):
        sr = [r for r in rows if r["seg"] == seg]
        x = summary(sr, "domestic"); x.pop("days"); x.pop("population")
        segs.append({"key": f"{seg[0]}-{seg[1]}", "label": f"{VENUES[seg[0]]['name']} {KIND_LABEL[seg[1]]}", "days": len(sr), **x})
    # 처음 시험 그대로: 논문 연구 때의 16일만, 공지된 종료 시각 기준, 공연장 평균
    first = [e for e in past if e["orig"]]
    orig_rows = []
    for e in first:
        tr = [t for t in train_for(e, first)]
        if e["venueKey"] != "KSPO" or e["endAssumed"] or not tr:
            continue
        keys = set().union(*[t["strict"]["dom"] for t in tr])
        pr = {k: mean(t["strict"]["dom"].get(k, 0) for t in tr) for k in keys}
        a0 = top5(e["strict"]["dom"])
        orig_rows.append({"h": len(set(top5(pr)) & set(a0)), "n": len(set(top5(e["strict"]["usual"])) & set(a0))})
    orig = {"meanHits60": round(mean(r["h"] for r in orig_rows), 2), "meanHitsNaive": round(mean(r["n"] for r in orig_rows), 2),
            "winTieLoss": [sum(r["h"] > r["n"] for r in orig_rows), sum(r["h"] == r["n"] for r in orig_rows), sum(r["h"] < r["n"] for r in orig_rows)]}
    strict = {"meanHits60": round(mean(r["sh"] for r in rows), 2), "meanHitsNaive": round(mean(r["sn"] for r in rows), 2),
              "winTieLoss": [sum(r["sh"] > r["sn"] for r in rows), sum(r["sh"] == r["sn"] for r in rows), sum(r["sh"] < r["sn"] for r in rows)]}
    peaks = Counter(e["peak"] for e in past)
    years = sorted({e["rawDate"][:4] for e in past})
    kinds = sorted({e["kind"] for e in past})
    validation = {
        "evaluatedDays": len(rows), "pastDays": len(past),
        "label": f"{years[0]}~{years[-1]}년 KSPO DOME·고척스카이돔 {'·'.join(KIND_LABEL[k] for k in kinds)} {len(rows)}일 · 내국인 · 후향 시험(그 행사 이전 자료만 사용, 이동이 몰린 한 시간 기준)",
        "method": adopted, "methodLabel": METHOD_LABEL[adopted],
        "methods": [{"key": m, "label": METHOD_LABEL[m], "meanHits60": score[m]["meanHits60"],
                     "meanHitsNaive": score[m]["meanHitsNaive"],
                     "meanAbsOutflowError": score[m]["meanAbsOutflowError"], "meanAbsDongError": score[m]["meanAbsDongError"]} for m in METHODS],
        "byPopulation": [summary(rows, "domestic"), summary(val[adopted]["all"], "all")],
        "segments": segs,
        "original": {"label": "2024년 KSPO DOME 9일(처음 시험: 공지된 종료 시각 기준, 공연장 평균)", "days": len(orig_rows), **orig},
        # 공지된 종료 시각 그대로(몰린 시간에 맞추지 않고) 채점한 값
        "strict": strict,
        # 지난 행사에서 이동이 몰린 한 시간이 공지 기준과 같았던 날 / 한 시간 일렀던 날 / 늦었던 날
        "peakShift": {"same": peaks[0], "earlier": peaks[-1], "later": peaks[1]},
        "caveats": [
            "생활이동은 시간 단위 추정 이동 건수이며 골목 손님 수가 아닙니다. '유입 후보 권역'으로만 씁니다.",
            "종료 후 60~180분 구간은 적중이 낮아 예보하지 않습니다.",
            "외국인을 포함한 전체 기준은 적중이 낮아 예보에는 내국인 기준을 씁니다.",
        ],
    }

    # 2) 지난 행사: 채택한 방식의 예보 vs 실측
    for e in past:
        v = VENUES[e["venueKey"]]
        train = e["train"]
        w = weights_for(adopted, e["attrs"], train)
        date = f"{e['rawDate'][:4]}-{e['rawDate'][4:6]}-{e['rawDate'][6:]}"
        ball = e["kind"] == "baseball"
        events.append({
            "id": e["id"], "venue": v["name"], "venueDong": v["dong"],
            "title": f"키움 히어로즈 홈경기{' · ' + e['memo'] if e['memo'] else ''}" if ball else f"{e['group']} 콘서트 ({e['rawDate'][:4]})",
            "artist": e["artist"], "genre": "프로야구" if ball else "대중음악", "style": "프로야구" if ball else STYLE.get(e["group"]),
            "type": e["kind"], "attendance": e["attendance"], "date": date, "weekday": WEEKDAYS[e["weekdayIdx"]],
            "start": e["start"], "durationMin": e["durationMin"], "endEstimate": hhmm(e["endMin"]),
            "endAssumed": e["endAssumed"], "anchorHour": e["anchor"], "peakShift": e["peak"], "kind": "past",
            "sources": [{"label": "경기 기록 출처" if ball else "공연 일정 출처", "url": e["source"]}],
        })
        actual = e["delta"]["dom"][0]
        act_picks = top5(actual)
        naive_picks = top5(e["usual"])
        fs = foreign_share(e["delta"]["all"][0], actual)
        pred = predict_from(train, weights=w)
        picks = top5(pred)
        hits = len(set(picks) & set(act_picks)) if picks else None
        if e["orig"] or ball:   # 경로 지도는 다가오는 공연, 처음 16일, 프로야구 경기만 계산한다(자료 크기)
            full_pred[e["id"]] = pred
        notes = []
        if not picks:
            notes.append("앞선 다른 공연군 사례가 없어 예보를 만들 수 없는 회차(평가 제외)")
        if e["endAssumed"]:
            notes.append(f"러닝타임 미확인 → {DEFAULT_DURATION}분 가정, 종료 시각 추정")
        if len(e["controls"]) < 2:
            notes.append(f"비교일 {len(e['controls'])}일뿐이라 실측 증가분이 불안정")
        forecasts.append({
            "eventId": e["id"], "method": adopted, "population": "domestic",
            "trainEventIds": [t["id"] for t, x in zip(train, w) if x > 0],
            "basis": basis_of(e["attrs"], train, w) if picks else None,
            "window": {"startHour": e["anchor"], "endHour": e["anchor"] + 1, "label": label(e["anchor"])},
            "predicted": scores(pred, picks, fs, mean_usual(train, weights=w)), "actual": scores(actual, act_picks, fs, e["usual"]),
            "naive": {"top5": naive_picks, "names": [names.get(k, (k, ""))[0] for k in naive_picks],
                      "hits": len(set(naive_picks) & set(act_picks))},
            "hits": hits,
            "timeline": timeline(e["delta"]["dom"], (picks or act_picks)[:5]),
            "outflow": outflow(e["delta"]["dom"], e["usual_off"]), "hourly": hourly_all(e["delta"]["dom"]),
            "missingOffsets": [o for o in OFFSETS if not e["avail"][o]],
            "controlDays": len(e["controls"]), "note": " / ".join(notes),
        })
        inc = {k: e["div"][k]["event"] - e["div"][k]["control"] for k in DIVS}
        tot = sum(inc.values())
        share = (inc["단기외국인"] + inc["장기외국인"]) / tot if tot > 0 else None
        measured[e["id"]] = {
            "window": f"종료 예정 후 정시 기준 첫 60분({label(e['anchor'])}), {v['name']} 소재동 출발",
            "domestic": e["div"]["내국인"], "shortTermForeign": e["div"]["단기외국인"],
            "longTermForeign": e["div"]["장기외국인"],
            "foreignShareOfIncrease": round(share, 2) if share is not None and 0 <= share <= 1 else None,
        }

    # 3) 다가오는 공연: 같은 가수의 지난 공연 → 관객층이 비슷한 가수 → 공연장 평균 순으로 가중
    up_csv = RESEARCH / "upcoming_events.csv"
    upcoming = []
    if up_csv.exists():
        with up_csv.open(encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f):
                vk = "KSPO" if "KSPO" in r["venue"] else "GOCHEOK" if "고척" in r["venue"] else None
                if not vk or not r.get("start") or len(r["start"]) != 5:
                    continue
                upcoming.append((vk, r))
    for vk, r in upcoming:
        v = VENUES[vk]
        target = attrs_of(r["artist"], "concert", WEEKDAYS.index(r["weekday"]), aud)
        base = [t for t in past if t["venueKey"] == vk and t["kind"] == "concert"]
        w = weights_for(adopted, target, base)
        assumed = not (r.get("duration_min") or "").strip()
        dur = int(r["duration_min"]) if not assumed else DEFAULT_DURATION
        sh, sm = map(int, r["start"].split(":"))
        anchor = anchor_hour(r["start"], dur)
        eid = f"{v['slug']}-{r['date'].replace('-', '')}-{r['start'].replace(':', '')}"
        events.append({
            "id": eid, "venue": v["name"], "venueDong": v["dong"], "title": r["title"], "artist": r["artist"],
            "genre": r.get("genre") or "대중음악", "style": STYLE.get(r["artist"]), "type": "concert", "date": r["date"], "weekday": r["weekday"], "start": r["start"],
            "durationMin": None if assumed else dur, "endEstimate": hhmm(sh * 60 + sm + dur), "endAssumed": assumed,
            "anchorHour": anchor, "kind": "upcoming",
            "sources": [{"label": f"출처 {i}", "url": r[k]} for i, k in enumerate(("source_url_1", "source_url_2"), 1) if r.get(k)],
        })
        by_off = {o: predict_from(base, "dom", "delta", o, w) for o in OFFSETS}
        pred = by_off[0]
        picks = top5(pred)
        full_pred[eid] = pred
        fs = {}
        for k in picks:
            vals = [x[k] for x in (foreign_share(t["delta"]["all"][0], t["delta"]["dom"][0]) for t in base) if x.get(k) is not None]
            fs[k] = mean(vals) if vals else None
        used = [(t, x) for t, x in zip(base, w) if x > 0]
        hour = hourly_all(by_off)
        mxw = max((x for _, x in used), default=1)
        # 과거 행사일 하나하나의 실제 값(점으로 보여 줄 것)과 가운데 절반 범위
        spread = {
            "days": [{"date": t["rawDate"], "name": t["artist"], "w": round(x / mxw, 2), "out": round(out_total(t["delta"]["dom"][0]))} for t, x in used],
            "dong": {k: [round(t["delta"]["dom"][0].get(k, 0)) for t, _ in used] for k in dict.fromkeys(picks + [d for d in ("11710561", "11710562") if d in hour])},
        }
        band = {"out": [round(wquant([(out_total(t["delta"]["dom"][0]), x) for t, x in used], q)) for q in (0.25, 0.75)],
                "dong": {k: [round(wquant([(t["delta"]["dom"][0].get(k, 0), x) for t, x in used], q)) for q in (0.25, 0.75)] for k in hour}}
        notes = [f"{v['name']} 지난 공연 {len(used)}일의 {'가중 ' if adopted == 'similar' else ''}평균 증가분으로 만든 예보"]
        if assumed:
            notes.append(f"러닝타임 미공지 → {DEFAULT_DURATION}분 가정, 종료 시각 추정")
        forecasts.append({
            "eventId": eid, "method": adopted, "population": "domestic",
            "trainEventIds": [t["id"] for t, _ in used], "basis": basis_of(target, base, w), "spread": spread, "band": band,
            "window": {"startHour": anchor, "endHour": anchor + 1, "label": label(anchor)},
            "predicted": scores(pred, picks, fs, mean_usual(base, weights=w)), "actual": None,
            "naive": {"top5": [], "names": [], "hits": None}, "hits": None,
            "timeline": timeline(by_off, picks[:5]), "outflow": outflow(by_off, {o: mean_usual(base, o, w) for o in OFFSETS}), "hourly": hour,
            "controlDays": None, "note": " / ".join(notes),
        })

    order = {"upcoming": 0, "past": 1}
    events.sort(key=lambda x: (order[x["kind"]], x["date"], x["start"]))
    write_json("events.json", {"generatedAt": now_iso(), "events": events})
    write_json("forecasts.json", {"generatedAt": now_iso(), "validation": validation, "forecasts": forecasts})
    write_json("_measured.json", measured)
    # 실제로 쓴 생활이동 날짜 수(출처 표기에 쓴다): 논문 연구 때 받은 날짜 / 본선에서 추가로 받은 날짜
    used = sorted({d for e in past for d in [e["rawDate"], *e["controls"]]})
    extra = [d for d in used if "od_extra" in str(day_path(d))]
    write_json("_used.json", {"dates": len(used), "extraDates": len(extra), "first": used[0], "last": used[-1],
                              "pastDays": len(past), "byKind": dict(Counter(e["kind"] for e in past)),
                              "artists": len({e["artist"] for e in past})})
    # 노선 경로 계산(routes.py)에 쓰는 동별 예보 전체(늘어나는 곳만). 화면에는 싣지 않는다.
    write_json("_pred.json", {k: {d: r1(v) for d, v in p.items() if v > 0} for k, p in full_pred.items()})
    return validation


if __name__ == "__main__":
    v = build()
    print(v["label"], "| 채택:", v["methodLabel"])
    for m in v["methods"]:
        print(" 방식", m)
    for b in v["byPopulation"]:
        print(b["population"], b["meanHits60"], b["meanHitsNaive"], b["meanHits60to180"], b["winTieLoss"], b["meanAbsOutflowError"], b["meanAbsDongError"])
    for x in v["segments"]:
        print(" 구간", x["label"], x["days"], x["meanHits60"], x["meanHitsNaive"], x["winTieLoss"])
    o = v["original"]
    print("처음 시험", o["days"], o["meanHits60"], o["meanHitsNaive"], o["winTieLoss"], "| 공지 기준", v["strict"], "| 몰린 시간", v["peakShift"])
