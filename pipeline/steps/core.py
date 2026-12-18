"""events.json · forecasts.json · audience_measured(중간) 생성.
방법: 검토자료/예보_기준선_점검.py 와 동일(공연 7일 전보다 앞선 같은 요일 비교일의 동별 중앙값을 빼고,
그 공연 7일 전보다 앞선 '다른 공연군' 회차의 평균 증가분으로 상위 5개 동을 고른다)."""
from __future__ import annotations
import csv
from statistics import mean, median
from collections import Counter
from common import (RAW_ROOT, RESEARCH, VENUES, WEEKDAYS, DEFAULT_DURATION, anchor_hour, dong_names,
                    hhmm, now_iso, shift, top5, window, write_json, read_csv)

OFFSETS = [-1, 0, 1, 2, 3]
DIVS = ["내국인", "단기외국인", "장기외국인"]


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
    rows = read_csv(RAW_ROOT / "02_연구설계/events.csv")
    out = []
    for r in sorted(rows, key=lambda r: (r["venue"], r["date"])):
        v = VENUES[r["venue"]]
        assumed = not r["duration_min"]
        dur = int(r["duration_min"]) if r["duration_min"] else DEFAULT_DURATION
        sh, sm = map(int, r["start"].split(":"))
        cutoff = shift(r["date"], -7)
        out.append({
            "id": f"{v['slug']}-{r['date']}-{r['start'].replace(':', '')}",
            "venueKey": r["venue"], "group": r["group"], "rawDate": r["date"], "cutoff": cutoff,
            "controls": [d for d in r["controls"].split(";") if d and d < cutoff],
            "start": r["start"], "durationMin": dur, "endAssumed": assumed,
            "endMin": sh * 60 + sm + dur, "anchor": anchor_hour(r["start"], dur),
            "source": r["source"], "weekdayIdx": int(r["weekday"]),
        })
    return out


def analyse(e):
    """회차 하나의 시간대별 증가분(내국인/전체), 평소 패턴, 구분별 이동."""
    origin = VENUES[e["venueKey"]]["dong"]
    e["delta"] = {"dom": {}, "all": {}}
    e["usual_off"] = {}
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


def predict_from(train, key="dom", which="delta", off=0):
    if not train:
        return {}
    src = [(t[which][key][off] if which == "delta" else t[which][key]) for t in train]
    keys = set().union(*src)
    return {k: mean(s.get(k, 0) for s in src) for k in keys}


def mean_usual(train, off=0):
    """학습 회차들의 '평소(비교일 중앙값)' 평균 — 동별."""
    if not train:
        return {}
    src = [t["usual_off"][off] for t in train]
    keys = set().union(*src)
    return {k: mean(s.get(k, 0) for s in src) for k in keys}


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


def outflow(src_by_off: dict, usual_by_off: dict | None = None):
    return [{"offset": o, "value": r1(sum(src_by_off[o].values())),
             **({"usual": r1(sum(usual_by_off[o].values()))} if usual_by_off else {})} for o in OFFSETS]


def label(anchor):
    return f"{anchor % 24}~{(anchor + 1) % 24 or 24}시"


def build():
    full_pred = {}
    past = [analyse(e) for e in load_past()]
    names = dong_names()
    events, forecasts, measured = [], [], {}
    val = {"dom": [], "all": []}

    for e in past:
        v = VENUES[e["venueKey"]]
        train = [t for t in past if t["venueKey"] == e["venueKey"] and t["rawDate"] < e["cutoff"] and t["group"] != e["group"]]
        date = f"{e['rawDate'][:4]}-{e['rawDate'][4:6]}-{e['rawDate'][6:]}"
        events.append({
            "id": e["id"], "venue": v["name"], "venueDong": v["dong"], "title": f"{e['group']} 콘서트 (2024)",
            "artist": e["group"], "genre": "대중음악", "date": date, "weekday": WEEKDAYS[e["weekdayIdx"]],
            "start": e["start"], "durationMin": e["durationMin"], "endEstimate": hhmm(e["endMin"]),
            "endAssumed": e["endAssumed"], "anchorHour": e["anchor"], "kind": "past",
            "sources": [{"label": "공연 일정 출처", "url": e["source"]}],
        })
        actual = e["delta"]["dom"][0]
        act_picks = top5(actual)
        naive_picks = top5(e["usual"])
        fs = foreign_share(e["delta"]["all"][0], actual)
        pred = predict_from(train)
        picks = top5(pred)
        hits = len(set(picks) & set(act_picks)) if picks else None
        full_pred[e["id"]] = pred
        notes = []
        if not picks:
            notes.append("앞선 다른 공연군 사례가 없어 예보를 만들 수 없는 회차(평가 제외)")
        if e["endAssumed"]:
            notes.append(f"러닝타임 미확인 → {DEFAULT_DURATION}분 가정, 종료 시각 추정")
        if len(e["controls"]) < 2:
            notes.append(f"비교일 {len(e['controls'])}일뿐이라 실측 증가분이 불안정")
        forecasts.append({
            "eventId": e["id"], "method": "baseline_mean_prior_other_groups", "population": "domestic",
            "trainEventIds": [t["id"] for t in train],
            "window": {"startHour": e["anchor"], "endHour": e["anchor"] + 1, "label": label(e["anchor"])},
            "predicted": scores(pred, picks, fs, mean_usual(train)), "actual": scores(actual, act_picks, fs, e["usual"]),
            "naive": {"top5": naive_picks, "names": [names.get(k, (k, ""))[0] for k in naive_picks],
                      "hits": len(set(naive_picks) & set(act_picks))},
            "hits": hits,
            "timeline": timeline(e["delta"]["dom"], (picks or act_picks)[:3]),
            "outflow": outflow(e["delta"]["dom"], e["usual_off"]),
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
        # 검증: KSPO, 러닝타임 확인, 학습 사례 있는 회차만 (기존 점검과 같은 9일)
        if e["venueKey"] == "KSPO" and not e["endAssumed"] and train:
            for key in ("dom", "all"):
                a0 = top5(e["delta"][key][0])
                p0 = top5(predict_from(train, key))
                if key == "dom":
                    n0 = naive_picks
                else:
                    origin = v["dong"]
                    _, usual_all = delta_window(e["rawDate"], origin, e["controls"], e["anchor"], 1, "all")
                    n0 = top5(usual_all)
                pl = top5(predict_from(train, key, "delta_late"))
                al = top5(e["delta_late"][key])
                val[key].append({"id": e["id"], "h": len(set(p0) & set(a0)), "n": len(set(n0) & set(a0)),
                                 "late": len(set(pl) & set(al))})

    def summary(key, name):
        rows = val[key]
        w = sum(r["h"] > r["n"] for r in rows); t = sum(r["h"] == r["n"] for r in rows); l = sum(r["h"] < r["n"] for r in rows)
        return {"population": name, "meanHits60": round(mean(r["h"] for r in rows), 2),
                "meanHitsNaive": round(mean(r["n"] for r in rows), 2),
                "meanHits60to180": round(mean(r["late"] for r in rows), 2), "winTieLoss": [w, t, l],
                "days": [{"eventId": r["id"], "hits": r["h"], "naive": r["n"]} for r in rows]}

    validation = {
        "evaluatedDays": len(val["dom"]),
        "label": "2024 KSPO DOME 9일 · 내국인 · 후향 시험(그 공연 이전 자료만 사용)",
        "byPopulation": [summary("dom", "domestic"), summary("all", "all")],
        "caveats": [
            "공연장 1곳(KSPO DOME), 2024년 2~3월 9일의 작은 표본입니다.",
            "생활이동은 시간 단위 추정 이동 건수이며 골목 손님 수가 아닙니다. '유입 후보 권역'으로만 씁니다.",
            "종료 후 60~180분 구간은 적중이 낮아 예보하지 않습니다.",
            "외국인을 포함한 전체 기준은 적중이 낮아 예보에는 내국인 기준을 씁니다.",
        ],
    }

    # 다가오는 공연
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
        base = [t for t in past if t["venueKey"] == vk]
        assumed = not (r.get("duration_min") or "").strip()
        dur = int(r["duration_min"]) if not assumed else DEFAULT_DURATION
        sh, sm = map(int, r["start"].split(":"))
        anchor = anchor_hour(r["start"], dur)
        eid = f"{v['slug']}-{r['date'].replace('-', '')}-{r['start'].replace(':', '')}"
        events.append({
            "id": eid, "venue": v["name"], "venueDong": v["dong"], "title": r["title"], "artist": r["artist"],
            "genre": r.get("genre") or "대중음악", "date": r["date"], "weekday": r["weekday"], "start": r["start"],
            "durationMin": None if assumed else dur, "endEstimate": hhmm(sh * 60 + sm + dur), "endAssumed": assumed,
            "anchorHour": anchor, "kind": "upcoming",
            "sources": [{"label": f"출처 {i}", "url": r[k]} for i, k in enumerate(("source_url_1", "source_url_2"), 1) if r.get(k)],
        })
        by_off = {o: predict_from(base, "dom", "delta", o) for o in OFFSETS}
        pred = by_off[0]
        picks = top5(pred)
        full_pred[eid] = pred
        fs_src = [foreign_share(t["delta"]["all"][0], t["delta"]["dom"][0]) for t in base]
        fs = {}
        for k in picks:
            vals = [s[k] for s in fs_src if s.get(k) is not None]
            fs[k] = mean(vals) if vals else None
        notes = [f"{v['name']} 2024년 공연 {len(base)}일의 평균 증가분으로 만든 예보"]
        if vk == "GOCHEOK":
            notes.append("고척은 과거 표본이 적어 참고용")
        if assumed:
            notes.append(f"러닝타임 미공지 → {DEFAULT_DURATION}분 가정, 종료 시각 추정")
        forecasts.append({
            "eventId": eid, "method": "baseline_mean_all_past", "population": "domestic",
            "trainEventIds": [t["id"] for t in base],
            "window": {"startHour": anchor, "endHour": anchor + 1, "label": label(anchor)},
            "predicted": scores(pred, picks, fs, mean_usual(base)), "actual": None,
            "naive": {"top5": [], "names": [], "hits": None}, "hits": None,
            "timeline": timeline(by_off, picks[:3]), "outflow": outflow(by_off, {o: mean_usual(base, o) for o in OFFSETS}),
            "controlDays": None, "note": " / ".join(notes),
        })

    order = {"upcoming": 0, "past": 1}
    events.sort(key=lambda x: (order[x["kind"]], x["date"], x["start"]))
    write_json("events.json", {"generatedAt": now_iso(), "events": events})
    write_json("forecasts.json", {"generatedAt": now_iso(), "validation": validation, "forecasts": forecasts})
    write_json("_measured.json", measured)
    # 노선 경로 계산(routes.py)에 쓰는 동별 예보 전체(늘어나는 곳만). 화면에는 싣지 않는다.
    write_json("_pred.json", {k: {d: r1(v) for d, v in p.items() if v > 0} for k, p in full_pred.items()})
    return validation


if __name__ == "__main__":
    v = build()
    for b in v["byPopulation"]:
        print(b["population"], b["meanHits60"], b["meanHitsNaive"], b["meanHits60to180"], b["winTieLoss"])
