"""환승 두 번 경로 보태기: transit.json / transit-gocheok.json 후처리.
사용: PYTHONPATH=.:steps .venv/bin/python steps/transit_two.py

막차 계산(transit.py)은 직통과 환승 1회만 만든다. 그래서 구일→수서처럼 두 번 갈아타면 훨씬 빠른 길이 빠진다.
이미 계산해 둔 값만으로 이어 붙인다:
  타는 역 B → (직통) → 길목 역 M → (M에서 집까지 가는 환승 1회 경로)
  걸리는 시간 = B→M 직통 + 환승 여유 + M→집,  막차 = min(B→M 직통 막차, M 막차 − 환승 여유 − B→M 시간)
기존 가장 빠른 길보다 8분 넘게 빠를 때만 넣는다(환승이 한 번 더 늘기 때문)."""
import json, sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent.parent / "public" / "data"   # 화면이 읽는 파일을 바로 고친다

def tmin(s):
    h, m = map(int, s.split(":")); return h * 60 + m

def fmt(t):
    t = int(round(t)); return f"{t // 60:02d}:{t % 60:02d}"

DAYS = ["weekday", "saturday", "holiday"]

def patch(name):
    path = DATA / name
    doc = json.loads(path.read_text(encoding="utf-8"))
    xfer = doc["rules"]["transferOtherMin"]
    by = {h["station"]: h for h in doc["homes"]}
    added = []
    for h in doc["homes"]:
        h["options"] = [o for o in h["options"] if o.get("transfers", 0) < 2]   # 다시 돌려도 같은 결과
        for b in doc["boardingStations"]:
            cur = [o for o in h["options"] if o["boarding"] == b["id"]]
            best = min((o["rideMin"] for o in cur), default=None)
            cands = []
            for M, (wd, sa, ho, ride_m, route_m) in (h.get("mid") or {}).items():
                if "환승" not in route_m or M == h["station"]:
                    continue
                d = next((o for o in by.get(M, {}).get("options", []) if o["boarding"] == b["id"] and o.get("transfers", 0) == 0), None)
                if not d:
                    continue
                l1 = d["route"].split("호선")[0]
                if route_m.startswith(f"{l1}호선"):   # 같은 노선으로 이어지면 환승이 아니다
                    continue
                ride = d["rideMin"] + xfer + ride_m
                last = {k: fmt(min(tmin(d["lastDeparture"][k]), tmin(v) - xfer - d["rideMin"])) for k, v in zip(DAYS, (wd, sa, ho))}
                cands.append({"boarding": b["id"], "lastDeparture": last, "rideMin": ride, "route": f"{l1}호선 → {M} 환승 → {route_m}", "transfers": 2, "exact": False})
            if not cands:
                continue
            c = min(cands, key=lambda o: o["rideMin"])
            if best is not None and c["rideMin"] <= best - 8:   # 원래 길이 없던 타는 역에는 새로 만들지 않는다
                h["options"].append(c)
                added.append((h["station"], b["name"], best, c["rideMin"], c["route"], c["lastDeparture"]["weekday"]))
    path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return added

if __name__ == "__main__":
    for name in sys.argv[1:] or ["transit.json", "transit-gocheok.json"]:
        a = patch(name)
        print(name, "환승 두 번 경로", len(a), "개")
        for r in sorted(a, key=lambda r: (r[2] or 999) - r[3], reverse=True)[:12]:
            print("  ", r)
