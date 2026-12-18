"""검증 기록을 독립 재집계하고, 추가 자료가 없는 환경에서도 두 CSV 경로를 시험한다."""
import json
import sys
from math import fsum
from pathlib import Path
from statistics import mean

import pytest
from scipy.stats import spearmanr

import common

sys.path.insert(0, str(common.HERE / "steps"))
import ml


@pytest.fixture(scope="module")
def report():
    path = common.OUT / "_ml.json"
    if not path.exists():
        pytest.skip("ml.py 실행 전")
    return json.loads(path.read_text())


def check_metrics(rows, methods):
    keys = {"venue", "similar", "ml_scale", "ml_direct"}
    assert {m["key"] for m in methods} == keys
    assert all(set(r["scores"]) == keys for r in rows)
    actual = [r["actual"] for r in rows]
    for m in methods:
        s = [r["scores"][m["key"]] for r in rows]
        out = [p["out"] for p in s]
        assert m["days"] == len(rows)
        assert all(0 <= p["hits"] <= 5 for p in s)
        assert m["meanHits60"] == pytest.approx(mean(p["hits"] for p in s))
        assert m["meanHitsNaive"] == pytest.approx(mean(r["naive"] for r in rows))
        assert m["meanAbsOutflowError"] == pytest.approx(mean(abs(a-b) for a, b in zip(actual, out)))
        assert m["meanAbsDongError"] == pytest.approx(mean(p["dongError"] for p in s))
        assert m["fallbackDays"] == sum(bool(p["fallback"]) for p in s)
        if min(len(set(actual)), len(set(out))) < 2:
            assert m["spearmanOutflow"] is None
        else:
            assert m["spearmanOutflow"] == pytest.approx(spearmanr(actual, out).statistic)


def test_metrics_and_selection(report):
    rows = report["evaluation"]
    assert report["nEval"] == len(rows) == len({r["eventId"] for r in rows})
    assert report["nEval"] == sum(s["days"] for s in report["segments"])
    check_metrics(rows, report["methods"])
    for segment in report["segments"]:
        group = [r for r in rows if r["segment"] == segment["key"]]
        assert segment["days"] == len(group)
        check_metrics(group, segment["methods"])
    for r in rows:
        p = report["pred"][r["eventId"]]
        assert p["oof"] and p["method"] == report["predMethod"] in ml.ML
        assert p["out"] == pytest.approx(fsum(p["dong"].values()))
        assert p["out"] == pytest.approx(r["scores"][p["method"]]["out"])
        for m in ml.ML:
            score = r["scores"][m]
            assert (score["fallback"] == "under8") == (len(p["trainEventIds"]) < 8)
            if score["fallback"]:
                assert score == dict(r["scores"]["similar"], fallback=score["fallback"])
    base, *others = report["methods"]
    assert base["key"] == "venue"
    qualified = [m for m in others if m["meanHits60"] >= base["meanHits60"]
                 and m["meanAbsOutflowError"] <= .95 * base["meanAbsOutflowError"] and base["meanAbsOutflowError"] > 0]
    chosen = min(qualified or [base], key=lambda m: (m["meanAbsOutflowError"], -m["meanHits60"]))
    assert report["adopted"] == chosen["key"]


def test_training_windows(report):
    # 수집 도중 행사가 더 들어와도 출력을 만든 시점의 행사 집합으로 대조한다.
    ids = {i for i, p in report["pred"].items() if p["oof"]}
    past = [e for e in ml.core.load_past() if e["id"] in ids]
    assert len(ids) == report["nPast"] == len(past)
    eligible = set()
    for e in past:
        train = ml.training_for(e, past)
        allowed = [t for t in past if t["venueKey"] == e["venueKey"] and t["kind"] == e["kind"]
                   and t["rawDate"] < common.shift(e["rawDate"], -7)
                   and (t["group"] != e["group"] or t["rawDate"] < common.shift(e["rawDate"], -30))]
        assert train == allowed
        p = report["pred"][e["id"]]
        assert p["trainEventIds"] == [t["id"] for t in train]
        if not train:
            assert p["out"] is None and p["dong"] == {}
        elif not e["endAssumed"]:
            eligible.add(e["id"])
    assert eligible == {r["eventId"] for r in report["evaluation"]}


def test_all_upcoming(report):
    expected = set()
    for e in common.read_csv(common.RESEARCH / "upcoming_events.csv"):
        slug = "kspo" if "KSPO" in e["venue"] else "gocheok"
        expected.add(f"{slug}-{e['date'].replace('-', '')}-{e['start'].replace(':', '')}")
    pred = {i: p for i, p in report["pred"].items() if not p["oof"]}
    assert set(pred) == expected and len(pred) == 32
    past = [e for e in ml.core.load_past() if e["id"] in report["pred"] and e["kind"] == "concert"]
    for eid, p in pred.items():
        assert p["dong"] and p["method"] == report["predMethod"]
        assert p["out"] == pytest.approx(fsum(p["dong"].values()))
        assert p["trainEventIds"] == [e["id"] for e in past if e["id"].split("-")[0] == eid.split("-")[0]]


def test_optional_csvs_and_attendance(tmp_path, monkeypatch):
    # 임시 경로에서만 가상 행사와 이동을 만들어 실제 수집 파일 및 산출물과 분리한다.
    raw, extra = tmp_path / "02_연구설계", tmp_path / "od_extra"
    raw.mkdir()
    extra.mkdir()
    header = "date,group,venue,start,duration_min,source,controls,weekday,kind,attendance\n"
    (raw / "events.csv").write_text(header)
    monkeypatch.setattr(ml.core, "CACHE", tmp_path)
    monkeypatch.setattr(ml.core, "RAW_ROOT", tmp_path)
    monkeypatch.setattr(ml.core, "has_day", lambda d: True)
    monkeypatch.setattr(ml.core, "HOLIDAYS", set())   # 가상 날짜(2월 10·11일)가 설 연휴라 공휴일 제외 규칙을 끈다
    assert not ml.core.load_past()
    for kind in ("concert", "baseball"):
        rows = [f"20240{m}10,g{m},GOCHEOK,18:00,150,test,20231201;20231208,4,{kind},{m*1000}\n"
                for m in (1, 2, 3)]
        (extra / f"events_{kind}.csv").write_text(header + "".join(rows))
    past = ml.core.load_past()
    assert len(past) == 3  # 같은 공연장·날짜는 core가 중복 제거한다.
    assert all(t["kind"] == "concert" for t in past)
    ball = extra / "events_baseball.csv"
    ball.write_text(ball.read_text().replace("10,g", "11,g"))
    past = ml.core.load_past()
    assert len(past) == 6
    for e in past:
        e["total"] = e["attendance"] / 10 - 50
        assert all(t["kind"] == e["kind"] for t in ml.training_for(e, past))
    for a in ml.attendance(past):
        assert a["n"] == len(a["points"]) == 3
        assert (a["pearson"], a["spearman"], a["per1000"]) == pytest.approx((1, 1, 100))


def test_artist_history_and_nested_features(monkeypatch):
    # 31일 전 동일 가수는 허용하고, 정확히 30일 전 동일 가수와 7일 전 타 가수는 제외한다.
    past = []
    for ago, artist in [(31, "A"), (30, "A"), (15, "B"), (7, "C"), (0, "A")]:
        day = common.shift("20250301", -ago)
        past.append(dict(rawDate=day, cutoff=common.shift(day, -7), kind="concert", venueKey="KSPO",
                         artist=artist, group=artist, total=ago, actual={"동": ago}, x={},
                         attrs=ml.core.attrs_of(artist, "concert", 0, {}), avail={0: True},
                         delta={"dom": {0: {"동": ago}}}, usual_off={0: {"동": ago * 2}}))
    target = past[-1]
    train = ml.training_for(target, past)
    assert [t["total"] for t in train] == [31, 15]
    assert ml.labels(target, train) == {"train_days": 2, "artist_days": 1, "artist_mean": 31}
    # 실제 학습 행에 들어간 동 통계도 행 자신과 바깥 시험에서 제외한 A의 30일 전 기록을 볼 수 없다.
    monkeypatch.setattr(ml, "vector", lambda x: [x["train_days"]])
    monkeypatch.setattr(ml, "fit", lambda rows, targets, direct=False: rows)
    first, second = ml.fit_both(train, ["동"])["ml_direct"]
    assert first == [0, None, None, None]
    assert second == pytest.approx([1, 31, 62, 31])
