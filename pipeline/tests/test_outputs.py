"""웹에서 읽는 정적 파일만 검사한다. 원자료나 환경변수는 필요 없다."""

import json
import re
from pathlib import Path
from statistics import mean

import pytest


DATA = Path(__file__).resolve().parents[2] / "public" / "data"
KEY_PATTERN = re.compile(r"sk-[A-Za-z0-9_-]{20,}|[0-9a-fA-F]{30,}")


def checked_text(path):
    # 실패 시 pytest의 비교 출력에도 일치한 문자열이 노출되지 않게 한다.
    text = path.read_text(encoding="utf-8")
    if KEY_PATTERN.search(text):
        pytest.fail(f"{path.relative_to(DATA)}에 API 키 의심 패턴이 있습니다.", pytrace=False)
    return text


def read_data(name):
    return json.loads(checked_text(DATA / name))


def test_no_api_key_patterns():
    for path in DATA.rglob("*"):
        if path.suffix.lower() in {".json", ".geojson"} and path.is_file():
            checked_text(path)


def test_domestic_validation_and_daily_hits():
    data = read_data("forecasts.json")
    validation = data["validation"]
    domestic, = (p for p in validation["byPopulation"] if p["population"] == "domestic")
    days = domestic["days"]
    assert validation["evaluatedDays"] == len(days) >= 9
    assert len({d["eventId"] for d in days}) == len(days)
    assert domestic["meanHits60"] == round(mean(d["hits"] for d in days), 2)
    assert domestic["meanHitsNaive"] == round(mean(d["naive"] for d in days), 2)
    margins = [d["hits"] - d["naive"] for d in days]
    assert [sum(m > 0 for m in margins), margins.count(0), sum(m < 0 for m in margins)] == domestic["winTieLoss"]
    # 처음 시험(2024 KSPO DOME 9일, 공연장 평균 방식)은 자료를 늘려도 그대로 재현돼야 한다
    orig = validation["original"]
    assert orig["days"] == 9
    assert (orig["meanHits60"], orig["meanHitsNaive"], orig["winTieLoss"]) == (3.11, 2.11, [6, 3, 0])
    assert validation["method"] in {"venue", "similar"}

    forecasts = {f["eventId"]: f for f in data["forecasts"]}
    for day in days:
        f = forecasts[day["eventId"]]
        assert f["population"] == "domestic"
        actual = {row["dong"] for row in f["actual"]}
        predicted = {row["dong"] for row in f["predicted"]}
        assert day["hits"] == f["hits"] == len(actual & predicted)
        assert day["naive"] == f["naive"]["hits"] == len(actual.intersection(f["naive"]["top5"]))


def test_prediction_ranks_and_levels():
    for forecast in read_data("forecasts.json")["forecasts"]:
        rows = forecast["predicted"]
        assert len(rows) in (0, 5), forecast["eventId"]
        if rows:
            assert sorted(r["rank"] for r in rows) == [1, 2, 3, 4, 5], forecast["eventId"]
            assert all(r["level"] in {"상", "중", "하"} for r in rows), forecast["eventId"]


def test_event_forecast_ids_match():
    events = [e["id"] for e in read_data("events.json")["events"]]
    forecasts = [f["eventId"] for f in read_data("forecasts.json")["forecasts"]]
    assert events and set(events) == set(forecasts)
    assert len(events) == len(set(events)) == len(forecasts)


def test_shop_coordinates_and_seed_visits():
    shops = read_data("shops.json")["items"]
    assert len([s for s in shops if not s.get("via")]) == 24   # 공연장 근처(인허가 위치)
    assert len([s for s in shops if s.get("via")]) >= 30       # 귀갓길 길목 역 주변(가상)
    for shop in shops:
        assert 37.4 <= shop["lat"] <= 37.6, shop["id"]
        assert 127.0 <= shop["lng"] <= 127.2, shop["id"]
        assert shop["seed"]["visits"] <= shop["seed"]["preselect"], shop["id"]


def test_last_departures():
    homes = read_data("transit.json")["homes"]
    assert len(homes) >= 300
    for home in homes:
        assert home["options"], home["station"]
        for option in home["options"]:
            times = option["lastDeparture"]
            assert {"weekday", "saturday", "holiday"} <= times.keys()
            for time in times.values():
                # 운행일 기준 익일 0~3시는 24~27시로 저장한다.
                assert re.fullmatch(r"(?:[01][0-9]|2[0-7]):[0-5][0-9]", time), home["station"]


def test_source_periods_and_credits():
    sources = read_data("meta.json")["sources"]
    assert len(sources) >= 10  # 역사마스터(OA-21232), 버스 노선·정류장(서울·경기) 추가
    assert any(s["stage"] == "사전 수집" for s in sources)
    for source in sources:
        for key in ("period", "credit"):
            assert isinstance(source[key], str) and source[key].strip(), (source["name"], key)


def test_audience_foreign_level_summary():
    data = read_data("audience.json")
    checks = [a["check"] for a in data["items"] if a["check"] is not None]
    assert data["checkSummary"]["checked"] == len(checks) >= 16
    assert data["checkSummary"]["matched"] == sum(c["foreignLevelMatched"] for c in checks)
