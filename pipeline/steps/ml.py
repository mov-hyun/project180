"""공연·경기 직후 첫 정시 60분 내국인 이동. 실행: PYTHONPATH=.:steps .venv/bin/python steps/ml.py"""
import csv
import json
from datetime import date, timedelta
from math import fsum
from statistics import mean

import holidays
import lightgbm as lgb
import numpy as np
import requests
from scipy.stats import rankdata

import core
from common import (CACHE, DEFAULT_DURATION, RESEARCH, VENUES, WEEKDAYS, anchor_hour,
                    now_iso, read_csv, shift, top5, write_json)

DIR = CACHE / "ml"
KR = holidays.KR()
METHODS = {**core.METHOD_LABEL, "ml_scale": "총 증가분 학습", "ml_direct": "동별 증가분 학습"}
ML = ("ml_scale", "ml_direct")
AUTO = dict(venue="공연장", kind="행사 종류", weekday="요일(월 0~일 6)", weekend="주말 여부",
            eve="다음 날 휴일 여부", month="월", anchor="예보 시작 시각(시)", start="시작 시각(자정부터 분)",
            duration="소요 시간(분)", duration_assumed="150분 가정 여부", run_day="연속 공연 일차",
            last_day="연속 공연 마지막 날", train_days="동일 공연장·종류 학습 일수",
            artist_days="같은 가수 학습 일수", artist_mean="같은 가수 평균 총 증가분(건)",
            profile_missing="관객층 정보 결측", family_missing="장르 묶음 결측",
            attendance_missing="관객 수 결측", weather_assumed="날씨 가정 여부")
AI = dict(female_pct="여성 관객 비율(%)", **{f"age_{b}": f"{b}대{' 이상' if b == 60 else ''} 등급"
          for b in range(10, 61, 10)}, foreign="외국인 등급", family="세부 장르 묶음")
SURVEY = dict(attendance="관객·관중 수(명)", rain="일 강수량(mm)", temp="일 평균 기온(°C)")
DONG = dict(dong_mean="동별 평균 증가분", dong_usual="동별 평소값 평균", dong_similar="동별 유사도 가중 증가분")
LABELS = AUTO | AI | SURVEY
CATEGORIES = {"venue": sorted(VENUES), "kind": sorted(core.KIND_LABEL), "family": sorted(set(core.FAMILY.values()))}
PARAMS = dict(objective="regression", learning_rate=0.05, num_leaves=6, min_data_in_leaf=4,
              seed=180, num_threads=1, deterministic=True, force_col_wise=True, verbosity=-1)
ROUNDS = 100


def upcoming():
    result = []
    for r in read_csv(RESEARCH / "upcoming_events.csv"):
        vk = "KSPO" if "KSPO" in r["venue"] else "GOCHEOK" if "고척" in r["venue"] else None
        if not vk or len(r.get("start") or "") != 5:
            continue
        day, start = r["date"].replace("-", ""), r["start"]
        duration = (r.get("duration_min") or "").strip()
        dur = int(duration) if duration else DEFAULT_DURATION
        result.append(dict(id=f"{VENUES[vk]['slug']}-{day}-{start.replace(':', '')}",
                           venueKey=vk, kind="concert", rawDate=day, artist=r["artist"], group=r["artist"],
                           weekdayIdx=WEEKDAYS.index(r["weekday"]), start=start, durationMin=dur,
                           endAssumed=not duration, anchor=anchor_hour(start, dur), attendance=None))
    return result


def training_for(e, past):
    if "cutoff" in e:
        return core.train_for(e, past)
    return [t for t in past if (t["venueKey"], t["kind"]) == (e["venueKey"], e["kind"])]


def weather(past):
    path = DIR / "weather.json"
    data = json.loads(path.read_text()) if path.exists() else {}
    years = {e["rawDate"][:4] for e in past}
    # 행사 없는 달도 예정 공연의 월평균에 쓰도록 과거 연도별로 일괄 조회한다.
    for y in sorted({e["rawDate"][:4] for e in past if e["rawDate"] not in data}):
        end = min(date(int(y), 12, 31), date.today() - timedelta(days=1))
        url = ("https://archive-api.open-meteo.com/v1/archive?latitude=37.52&longitude=127.12"
               f"&start_date={y}-01-01&end_date={end}&daily=precipitation_sum,temperature_2m_mean&timezone=Asia%2FSeoul")
        try:
            response = requests.get(url, timeout=(4, 12))
            response.raise_for_status()
            d = response.json()["daily"]
            for day, p, a in zip(d["time"], d["precipitation_sum"], d["temperature_2m_mean"], strict=True):
                data[day.replace("-", "")] = [p, a]
        except (requests.RequestException, ValueError, KeyError, TypeError) as ex:
            print(y, "날씨 수집 실패, 없는 날짜는 결측 처리", type(ex).__name__)
    path.write_text(json.dumps(data, sort_keys=True, allow_nan=False))
    temp = {}
    for day, (_, a) in data.items():
        if day[:4] in years and a is not None:
            temp.setdefault(int(day[4:6]), []).append(a)
    return data, {m: mean(vals) for m, vals in temp.items()}


def prepare(events, aud, data, temp):
    dates = {(e["venueKey"], e["group"], e["rawDate"]) for e in events}
    for e in events:
        v, g, day = e["venueKey"], e["group"], e["rawDate"]
        dt, wd, artist = date.fromisoformat(day), e["weekdayIdx"], e["artist"]
        run = 1
        while (v, g, shift(day, -run)) in dates:
            run += 1
        h, m = map(int, e["start"].split(":"))
        future = "cutoff" not in e
        rain, avg = (0, temp.get(dt.month)) if future else data.get(day, (None, None))
        e["attrs"] = core.attrs_of(artist, e["kind"], wd, aud)
        a = aud.get(artist) or {}
        ages = a.get("ageLevels") or []
        family = core.FAMILY.get(core.STYLE.get(artist))
        ai = dict(female_pct=a.get("femalePct"), foreign={"낮음": 0, "보통": 1, "높음": 2}.get(a.get("foreignLevel")))
        ai.update({f"age_{10*i+10}": ages[i] if i < len(ages) else None for i in range(6)})
        e["x"] = dict(venue=v, kind=e["kind"], weekday=wd, weekend=int(wd >= 5), month=dt.month,
                      eve=int(wd in (4, 5) or dt + timedelta(days=1) in KR), anchor=e["anchor"], start=60*h+m,
                      duration=e["durationMin"], duration_assumed=int(e["endAssumed"]), run_day=run,
                      last_day=int((v, g, shift(day, 1)) not in dates), family=family, family_missing=int(family is None),
                      profile_missing=int(None in ai.values()), attendance=e["attendance"],
                      attendance_missing=int(e["attendance"] is None), rain=rain, temp=avg,
                      weather_assumed=int(future), **ai)
        if not future:
            e["actual"] = e["delta"]["dom"][0]
            e["total"] = fsum(e["actual"].values())


def labels(e, train):
    same = [t["total"] for t in train if t["artist"] == e["artist"]]
    return dict(e["x"], train_days=len(train), artist_days=len(same), artist_mean=mean(same) if same else None)


def vector(x):
    return [CATEGORIES[k].index(x[k]) if k in CATEGORIES and x[k] is not None else x[k] for k in LABELS]


def baselines(e, train):
    return {m: core.predict_from(train, weights=core.weights_for(m, e["attrs"], train)) for m in ("venue", "similar")}


def largest(d, n):
    return sorted(d, key=lambda k: (-d[k], k))[:n]


def long_rows(x, preds, train, dongs):
    means = (preds["venue"], core.mean_usual(train), preds["similar"])
    return [x + [src.get(k, 0) if src else None for src in means] for k in dongs]


def fit(rows, targets, direct=False):
    names = list(LABELS) + (list(DONG) if direct else [])
    data = lgb.Dataset(np.asarray(rows, dtype=float), label=targets, feature_name=names, categorical_feature=list(CATEGORIES))
    return lgb.train(PARAMS, data, num_boost_round=ROUNDS)


def fit_both(train, dongs):
    small, long, y = [], [], []
    for t in train:
        # 각 학습 행의 과거 통계도 바깥 시험이 허용한 자료 안에서만 다시 계산한다.
        inner = core.train_for(t, train)
        x = vector(labels(t, inner))
        small.append(x)
        long.extend(long_rows(x, baselines(t, inner), inner, dongs))
        y.extend(t["actual"].get(k, 0) for k in dongs)
    return {"ml_scale": fit(small, [t["total"] for t in train]), "ml_direct": fit(long, y, True)}


def forecast(e, train, row, models):
    preds = baselines(e, train)
    similar = preds["similar"]
    fallback = {m: None for m in ML}
    if len(train) < 8:
        reason = "under8" if train else "noHistory"
        return {**preds, **dict.fromkeys(ML, similar)}, dict.fromkeys(ML, reason), {}
    key = tuple(t["id"] for t in train)
    dongs = largest(preds["venue"], 60)
    if key not in models:
        models[key] = fit_both(train, dongs)
    pair = models[key]
    x = vector(row)
    scale = float(pair["ml_scale"].predict(np.asarray([x], dtype=float), num_threads=1)[0])
    base = fsum(similar.values())
    if base <= 0 or scale <= 0:
        preds["ml_scale"] = similar
        fallback["ml_scale"] = "nonpositive"
    else:
        preds["ml_scale"] = {k: v * (scale / base) for k, v in similar.items()}
    long = np.asarray(long_rows(x, preds, train, dongs), dtype=float)
    preds["ml_direct"] = dict(zip(dongs, pair["ml_direct"].predict(long, num_threads=1).tolist()))
    return preds, fallback, pair


def corr(x, y, ranks=False):
    if len(set(x)) < 2 or len(set(y)) < 2:
        return None
    if ranks:
        x, y = rankdata(x), rankdata(y)
    return float(np.corrcoef(x, y)[0, 1])


def attendance(past):
    rows = []
    for kind in ("concert", "baseball"):
        points = [[e["attendance"], e["total"], e["rawDate"]] for e in past
                  if e["kind"] == kind and e["attendance"] is not None]
        x, y = [p[0] for p in points], [p[1] for p in points]
        slope = None
        if len(set(x)) > 1:
            dx = np.asarray(x) - mean(x)
            slope = float(1000 * (dx @ (np.asarray(y) - mean(y))) / (dx @ dx))
        rows.append(dict(kind=kind, n=len(x), pearson=corr(x, y), spearman=corr(x, y, True),
                         per1000=slope, points=points))
    return rows


def evaluate(e, preds, fallback):
    actual = e["actual"]
    picks, ten = set(top5(actual)), largest(actual, 10)
    scores = {}
    for m, pred in preds.items():
        scores[m] = dict(hits=len(picks.intersection(top5(pred))), out=fsum(pred.values()),
                         dongError=mean(abs(actual[k] - pred.get(k, 0)) for k in ten),
                         fallback=fallback.get(m))
    return dict(eventId=e["id"], segment=f"{e['venueKey']}-{e['kind']}", actual=e["total"],
                naive=len(picks.intersection(top5(e["usual"]))), scores=scores)


def metrics(rows):
    actual = [r["actual"] for r in rows]
    result = []
    for m, label in METHODS.items():
        scores = [r["scores"][m] for r in rows]
        predicted = [s["out"] for s in scores]
        result.append(dict(key=m, label=label, days=len(scores), meanHits60=mean(s["hits"] for s in scores),
                           meanHitsNaive=mean(r["naive"] for r in rows),
                           meanAbsOutflowError=mean(abs(a-b) for a, b in zip(actual, predicted)),
                           spearmanOutflow=corr(actual, predicted, True),
                           meanAbsDongError=mean(s["dongError"] for s in scores),
                           fallbackDays=sum(bool(s["fallback"]) for s in scores),
                           under8Days=sum(s["fallback"] == "under8" for s in scores)))
    return result


def choose(methods):
    base = next(m for m in methods if m["key"] == "venue")
    max_error = base["meanAbsOutflowError"] * .95
    eligible = [m for m in methods if m["key"] != "venue" and m["meanHits60"] >= base["meanHits60"]
                and max_error > 0 and m["meanAbsOutflowError"] <= max_error]

    def order(m):
        return m["meanAbsOutflowError"], -m["meanHits60"]

    winner = min(eligible, key=order, default=base)
    candidates = [m for m in eligible if m["key"] in ML] or [m for m in methods if m["key"] in ML]
    best_ml = min(candidates, key=order)
    if eligible:
        reason = f"{winner['label']} 방식이 공연장 평균 이상 적중하고 총량 오차를 5% 이상 줄인 방식 중 오차가 가장 작습니다."
    else:
        reason = "공연장 평균 이상의 적중 수와 총량 절대 오차 5% 이상 감소를 함께 충족한 방식이 없어 공연장 평균을 유지합니다."
    return winner["key"], reason, best_ml["key"]


def importance(fits, method):
    names = LABELS | (DONG if method == "ml_direct" else {})
    gains = []
    for pair in fits:
        gain = pair[method].feature_importance(importance_type="gain")
        gains.append(gain / gain.sum() if gain.sum() else gain)
    values = dict(zip(names, np.mean(gains, axis=0).tolist())) if gains else {}
    return [dict(key=k, label=names[k], value=values[k]) for k in largest(values, 10)]


def build():
    DIR.mkdir(parents=True, exist_ok=True)
    past = [core.analyse(e) for e in core.load_past()]
    future = upcoming()
    prepare(past + future, core.audience_attrs(), *weather(past))
    rows, tests, fits, models, raw = [], [], [], {}, {}
    for e in past + future:
        train = training_for(e, past)
        x = labels(e, train)
        hist = "cutoff" in e
        rows.append(dict(eventId=e["id"], date=e["rawDate"], artist=e["artist"],
                         phase="past" if hist else "upcoming", **x))
        preds, fallback, pair = forecast(e, train, x, models)
        raw[e["id"]] = (hist, [t["id"] for t in train], preds, fallback)
        if hist and not e["endAssumed"] and train:
            tests.append(evaluate(e, preds, fallback))
            if pair:
                fits.append(pair)

    with (DIR / "features.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["eventId", "date", "artist", "phase", *LABELS])
        writer.writeheader()
        writer.writerows(rows)
    methods = metrics(tests)
    adopted, reason, best = choose(methods)
    segments = []
    for key in sorted({r["segment"] for r in tests}):
        v, kind = key.split("-")
        part = [r for r in tests if r["segment"] == key]
        segments.append(dict(key=key, label=f"{VENUES[v]['name']} {core.KIND_LABEL[kind]}",
                             days=len(part), methods=metrics(part)))
    pred = {}
    for eid, (hist, ids, preds, fallback) in raw.items():
        dong = preds[best]
        pred[eid] = dict(method=best, out=fsum(dong.values()) if ids else None, dong=dict(sorted(dong.items())),
                         oof=hist, trainEventIds=ids, fallback=fallback[best])
    features = [dict(key=k, label=v, source=src) for src, labels_ in
                [("자동 계산", AUTO), ("AI 추정", AI), ("조사", SURVEY)] for k, v in labels_.items()]
    result = dict(generatedAt=now_iso(), nPast=len(past), nEval=len(tests), library=f"lightgbm {lgb.__version__}",
                  features=features, dongFeatures=[dict(key=k, label=v, source="자동 계산") for k, v in DONG.items()],
                  methods=methods, segments=segments, adopted=adopted, adoptedReason=reason,
                  predMethod=best, importance=importance(fits, best), importanceDays=len(fits),
                  attendance=attendance(past), pred=pred, evaluation=tests)
    write_json("_ml.json", result)
    return result


if __name__ == "__main__":
    doc = build()
    print(doc["library"], "과거", doc["nPast"], "시험", doc["nEval"], "채택", doc["adopted"])
    for m in doc["methods"]:
        print(m)
    print(doc["adoptedReason"])
