"""지난 행사일을 비 온 날과 아닌 날로 나눠 이동 규모와 예보 적중을 비교한다(날씨가 예보에 도움이 되는지 확인).
지난 날씨: Open-Meteo 과거 재분석(시간별 강수·기온). 기상청 단기예보는 앞으로 사흘만 나오므로 지난 날에는 쓸 수 없다."""
import json
from datetime import date, timedelta
from statistics import mean, median

import requests

import core
from common import CACHE, OUT, top5, write_json

PATH = CACHE / "ml" / "weather_hourly.json"
LOC = {"KSPO": (37.52, 127.12), "GOCHEOK": (37.498, 126.867)}


def hourly(years):
    w = json.loads(PATH.read_text()) if PATH.exists() else {}
    for vk, (la, lo) in LOC.items():
        for y in sorted(years):
            if f"{vk}{y}" in w.get("_done", []):
                continue
            end = min(date(int(y), 12, 31), date.today() - timedelta(days=6))
            r = requests.get("https://archive-api.open-meteo.com/v1/archive", timeout=(5, 40), params={
                "latitude": la, "longitude": lo, "start_date": f"{y}-01-01", "end_date": str(end),
                "hourly": "precipitation,temperature_2m", "timezone": "Asia/Seoul"})
            r.raise_for_status()
            h = r.json()["hourly"]
            for t, p, a in zip(h["time"], h["precipitation"], h["temperature_2m"]):
                w[f"{vk}{t[:4]}{t[5:7]}{t[8:10]}{t[11:13]}"] = [p, a]
            w.setdefault("_done", []).append(f"{vk}{y}")
    PATH.parent.mkdir(parents=True, exist_ok=True)
    PATH.write_text(json.dumps(w))
    return w


def at(w, vk, day, hour):
    """종료 직전 두 시간과 몰린 한 시간의 강수 합(mm), 그 시간 기온"""
    rain, temp = [], None
    for h in (hour - 2, hour - 1, hour):
        d, hh = day, h
        if hh >= 24:
            d = (date(int(day[:4]), int(day[4:6]), int(day[6:])) + timedelta(days=1)).strftime("%Y%m%d"); hh -= 24
        v = w.get(f"{vk}{d}{hh:02d}")
        if v:
            rain.append(v[0] or 0); temp = v[1]
    return sum(rain), temp


def build():
    past = [core.analyse(e) for e in core.load_past()]
    aud = core.audience_attrs()
    w = hourly({e["rawDate"][:4] for e in past})
    rows = []
    for e in past:
        e["attrs"] = core.attrs_of(e["artist"], e["kind"], e["weekdayIdx"], aud)
    for e in past:
        rain, temp = at(w, e["venueKey"], e["rawDate"], e["anchor"])
        if temp is None:
            continue
        d = e["delta"]["dom"][0]
        tr = core.train_for(e, past)
        h = n = None
        if tr and not e["endAssumed"]:
            pr = core.predict_from(tr, "dom", "delta", 0, core.weights_for("similar", e["attrs"], tr))
            h, n = len(set(top5(pr)) & set(top5(d))), len(set(top5(e["usual"])) & set(top5(d)))
        rows.append({"rain": rain >= 0.5, "temp": temp, "total": sum(d.values()), "h": h, "n": n})

    def group(label, rs):
        hs = [r["h"] for r in rs if r["h"] is not None]
        return {"label": label, "days": len(rs), "medianTotal": round(median(r["total"] for r in rs)) if rs else None,
                "scoredDays": len(hs), "meanHits": round(mean(hs), 2) if hs else None,
                "meanHitsNaive": round(mean(r["n"] for r in rs if r["n"] is not None), 2) if hs else None}
    out = {"source": "Open-Meteo 과거 재분석(시간별 강수·기온), 공연장 위치", "rule": "종료 직전 두 시간과 몰린 한 시간의 강수 합 0.5mm 이상이면 비 온 날",
           "groups": [group("비 온 날", [r for r in rows if r["rain"]]), group("비 없는 날", [r for r in rows if not r["rain"]]),
                      group("5도 미만", [r for r in rows if r["temp"] < 5]), group("5~20도", [r for r in rows if 5 <= r["temp"] < 20]),
                      group("20도 이상", [r for r in rows if r["temp"] >= 20])]}
    write_json(OUT / "_weather_check.json", out)
    return out


if __name__ == "__main__":
    for g in build()["groups"]:
        print(g)
