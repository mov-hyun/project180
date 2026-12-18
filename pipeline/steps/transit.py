"""transit.json: 시범 권역 탑승역 → 귀가역 '마지막으로 탈 수 있는 열차' 시각.
자료: 서울교통공사 지하철 호선별 첫차와 막차 정보(OA-15492). 역별 막차 시각·출발역·도착역만 있으므로
 (A) 탑승역 막차가 귀가역까지 가면 그 시각(확정),
 (B) 귀가역의 막차가 탑승역을 지나오면 귀가역 막차 시각 − 구간 운행 시간(같은 열차의 역별 시각 차로 계산),
 (C) 환승 1회: 앞 구간 도착 + 환승 여유가 뒤 구간 막차보다 이르도록 역산
중 가장 늦은 값을 쓴다. 계산되지 않는 경로는 넣지 않는다."""
from __future__ import annotations
import heapq, json, re
from collections import defaultdict
from common import CACHE, now_iso, read_json, write_json

DOWS = {1: "weekday", 2: "saturday", 3: "holiday"}
XFER_OTHER, XFER_SAME, TOL = 5, 3, 1.6
# 귀갓길 길목 역(midway.py와 같은 목록)
MID = ["석촌", "천호", "군자", "종합운동장", "왕십리", "신논현", "고속터미널", "가락시장", "삼성", "강남", "강동", "아차산", "선정릉", "동대문역사문화공원", "답십리", "오금"]
ALIAS = {"총신대입구": "이수", "서울": "서울역"}


def norm(s: str) -> str:
    s = re.sub(r"\(.*?\)", "", s or "").strip()
    return ALIAS.get(s, s)


def tmin(s: str):
    s = (s or "").strip()
    if len(s) < 4 or not s.isdigit():
        return None
    h, m, sec = int(s[:2]), int(s[2:4]), int(s[4:6] or 0) if len(s) >= 6 else 0
    if h < 4:
        h += 24
    return h * 60 + m + sec / 60


def fmt(t: float) -> str:
    t = int(t)  # 내림(보수적)
    return f"{t // 60:02d}:{t % 60:02d}"


def build(graph_only=False, boarding=None, mid=None, out="transit.json", prefer_short=False):
    """boarding·mid·out 을 주면 다른 공연장(고척스카이돔)용 막차 자료를 같은 방식으로 만든다."""
    rows = json.loads((CACHE / "trains.json").read_text(encoding="utf-8"))
    fetched = rows["fetchedAt"]
    rows = rows["rows"]
    edges = defaultdict(dict)            # (line,dir) -> {(a,b): minutes}
    last = defaultdict(dict)             # (line,dir,dow) -> {station: (t, origin, dest)}
    lines_of = defaultdict(set)
    groups = defaultdict(list)
    filled = []
    for r in rows:
        ln, d, dow, st = r["_line"], r["_dir"], r["_dow"], norm(r["STTN"])
        lines_of[st].add(ln)
        tl = tmin(r["LSTTM_HRM"])
        if tl is not None:
            o, de = norm(r["LSTTM_DPTRE_STTN"]), norm(r["LSTTM_ARVL_STTN"])
            cur = last[(ln, d, dow)].get(st)
            if cur is None or tl > cur[0]:
                last[(ln, d, dow)][st] = (tl, o, de)
            groups[(ln, d, dow, "L", o, de)].append((tl, st))
        tf = tmin(r["FSTT_HRM"])
        if tf is not None:
            groups[(ln, d, dow, "F", norm(r["FSTT_DPTRE_STTN"]), norm(r["FSTT_ARVL_STTN"]))].append((tf, st))
    for (ln, d, *_), sts in groups.items():
        sts = sorted(set(sts))
        for (t1, a), (t2, b) in zip(sts, sts[1:]):
            w = t2 - t1
            if a != b and 0.4 < w < 30:
                e = edges[(ln, d)]
                e[(a, b)] = min(w, e.get((a, b), 99))

    # 막차·첫차가 구간별로 다른 열차라 그룹 경계에서 연결이 끊긴다 → 반대 방향 운행 시간, 그다음 역 코드 순서(2분 가정)로 메운다.
    for ln in range(1, 10):
        for d, o in ((1, 2), (2, 1)):
            for (a, b), w in list(edges[(ln, o)].items()):
                edges[(ln, d)].setdefault((b, a), w)
    codes = defaultdict(dict)
    for r in rows:
        m = re.fullmatch(r"(P?)(\d+)", (r["OTSD_CD"] or "").strip())
        if m:
            codes[r["_line"]][norm(r["STTN"])] = (m.group(1), int(m.group(2)))
    for ln, cs in codes.items():
        by = {v: k for k, v in cs.items()}
        pairs = []
        for (pre, n), st in by.items():
            nxt = by.get((pre, n + 1))
            if nxt:
                pairs.append((st, nxt))
            if pre == "P" and (pre, n - 1) not in by and ("", n - 1) in by:
                pairs.append((by[("", n - 1)], st))
        for d in (1, 2):
            e = edges[(ln, d)]
            up = sum(1 for (a, b) in e if a in cs and b in cs and cs[a][0] == cs[b][0] and cs[b][1] > cs[a][1])
            down = sum(1 for (a, b) in e if a in cs and b in cs and cs[a][0] == cs[b][0] and cs[b][1] < cs[a][1])
            for a, b in pairs:
                x, y = (a, b) if up >= down else (b, a)
                if (x, y) not in e:
                    e[(x, y)] = 2.0
                    filled.append((ln, d, x, y))

    if graph_only:  # routes.py가 같은 노선망을 쓴다
        return edges, lines_of

    dist = {}
    for key, e in edges.items():
        adj = defaultdict(list)
        for (a, b), w in e.items():
            adj[a].append((b, w))
        nodes = set(adj) | {b for (_, b) in e}
        for s in nodes:
            best = {s: 0.0}
            pq = [(0.0, s)]
            while pq:
                c, u = heapq.heappop(pq)
                if c > best.get(u, 1e9):
                    continue
                for v, w in adj[u]:
                    if c + w < best.get(v, 1e9):
                        best[v] = c + w
                        heapq.heappush(pq, (c + w, v))
            dist[(key, s)] = best

    svcs = defaultdict(list)   # (line,dir,dow) -> [(origin, dest, [(t, station)])]
    for (ln, d, dow, kind, o, de), lst in groups.items():
        if kind == "L":
            svcs[(ln, d, dow)].append((o, de, lst))

    def dd(ln, d, a, b):
        return dist.get(((ln, d), a), {}).get(b)

    def on_path(ln, d, a, mid, b):
        x, y, z = dd(ln, d, a, mid), dd(ln, d, mid, b), dd(ln, d, a, b)
        return x is not None and y is not None and z is not None and abs(x + y - z) <= TOL and x <= z + TOL

    memo = {}

    def direct(B, H, ln, dow):
        """(출발 가능 최종 시각, 소요분, 확정 여부) 또는 None"""
        k = (B, H, ln, dow)
        if k not in memo:
            memo[k] = direct0(B, H, ln, dow)
        return memo[k]

    def direct0(B, H, ln, dow):
        best = None
        rides = [r for r in (dd(ln, 1, B, H), dd(ln, 2, B, H)) if r is not None and r > 0]
        for d in (1, 2):
            ride = dd(ln, d, B, H)
            if ride is None or ride <= 0:
                continue
            if prefer_short and ride > min(rides) + 6:   # 순환선을 멀리 도는 방향은 쓰지 않는다
                continue
            lt = last[(ln, d, dow)]
            if prefer_short:
                # 막차 계열(출발·종착별)마다: B를 지나 H까지 가는 열차면, 아는 역의 시각에서 B 통과 시각을 거꾸로 셈한다
                for (o, de, lst) in svcs[(ln, d, dow)]:
                    if not (B == o or on_path(ln, d, o, B, de)) or not (H == de or on_path(ln, d, B, H, de)):
                        continue
                    hit = next(((tl, x) for tl, x in lst if x == B), None)
                    if hit:
                        cand = (hit[0], ride, True)
                    else:
                        tl, x = lst[0]
                        fwd, back = dd(ln, d, B, x), dd(ln, d, x, B)
                        if fwd is None and back is None:
                            continue
                        cand = (tl - fwd if fwd is not None else tl + back, ride, False)
                    best = max(best, cand) if best else cand
            if B in lt:
                t, o, de = lt[B]
                if de == H or on_path(ln, d, B, H, de):
                    cand = (t, ride, True)
                    best = max(best, cand) if best else cand
            if H in lt:
                t, o, de = lt[H]
                if o == B or on_path(ln, d, o, B, H):
                    cand = (t - ride, ride, False)
                    best = max(best, cand) if best else cand
        return best

    if boarding is None:
        boarding = read_json("shops.json")["pilotArea"]["stations"]
    homes_out = []
    all_st = sorted(lines_of)
    def options(H, blist):
        opts = []
        for b in blist:
            B = b["name"]
            if B == H:
                continue
            per_dow, meta = {}, None
            for dow, dname in DOWS.items():
                best = None
                for l1 in lines_of[B]:
                    if l1 in lines_of[H]:
                        r = direct(B, H, l1, dow)
                        if r:
                            cand = (r[0], -0, r[1], f"{l1}호선 직통", 0, None, r[2])
                            best = max(best, cand) if best else cand
                    # 환승 1회 (같은 노선 갈아타기 포함)
                    for T in [s for s in all_st if l1 in lines_of[s] and s not in (B, H)]:
                        leg1 = direct(B, T, l1, dow)
                        if not leg1:
                            continue
                        for l2 in lines_of[T]:
                            if l2 not in lines_of[H]:
                                continue
                            if l2 == l1 and l1 in lines_of[H] and direct(B, H, l1, dow) and direct(B, H, l1, dow)[2]:
                                continue
                            leg2 = direct(T, H, l2, dow)
                            if not leg2:
                                continue
                            x = XFER_SAME if l2 == l1 else XFER_OTHER
                            dep = min(leg1[0], leg2[0] - x - leg1[1])
                            total = leg1[1] + x + leg2[1]
                            route = (f"{l1}호선 → {T} 환승 → {l2}호선" if l2 != l1 else f"{l1}호선 → {T}에서 뒤 열차로 갈아타기")
                            cand = (dep, -total, total, route, 1, T, False)
                            best = max(best, cand) if best else cand
                if best:
                    per_dow[dname] = fmt(best[0])
                    if dname == "saturday" or meta is None:
                        meta = best
            if len(per_dow) == 3 and meta:
                opts.append({"boarding": b["id"], "lastDeparture": per_dow, "rideMin": round(meta[2]),
                             "route": meta[3], "transfers": meta[4], "exact": bool(meta[6])})
        return opts

    # 귀갓길 길목 역: 공연장 → 길목 역 → 집. 길목 역을 거쳐도 6분 넘게 돌지 않는 경우만 '가는 길'로 본다
    mids = [{"id": f"mid:{m}", "name": m} for m in (mid or MID) if m in lines_of]
    to_mid = {m["name"]: options(m["name"], boarding) for m in mids}
    for H in all_st:
        opts = options(H, boarding)
        if not opts:
            continue
        item = {"station": H, "lines": sorted(lines_of[H]), "options": opts}
        direct_ride = min(o["rideMin"] for o in opts)
        mid = {}
        for m in mids:
            if m["name"] == H or not to_mid[m["name"]]:
                continue
            first = min(o["rideMin"] for o in to_mid[m["name"]])
            if first >= direct_ride + 6:
                continue
            mo = options(H, [m])
            if mo and first + mo[0]["rideMin"] <= direct_ride + 6:
                o = mo[0]
                mid[m["name"]] = [o["lastDeparture"]["weekday"], o["lastDeparture"]["saturday"], o["lastDeparture"]["holiday"], o["rideMin"], o["route"]]
        if mid:
            item["mid"] = mid
        homes_out.append(item)
    write_json(out, {
        "generatedAt": now_iso(), "boardingStations": boarding, "homes": homes_out,
        "rules": {"exitBufferMin": 15, "safetyMarginMin": 10, "transferOtherMin": XFER_OTHER, "transferSameMin": XFER_SAME},
        "source": "서울 열린데이터광장 서울교통공사_지하철 호선별 첫차와 막차 정보(OA-15492)", "fetchedAt": fetched,
        "filledLinks": len(filled),
        "notice": "1~9호선 역만 지원합니다. 환승·역산 경로는 추정값이며 실제 운행은 당일 사정에 따라 달라질 수 있습니다.",
    })
    return homes_out


if __name__ == "__main__":
    hs = build()
    print("homes", len(hs))
    pick = {"군자", "광화문", "강남", "홍대입구", "노원", "수서", "김포공항", "천호", "사당", "서울역", "하남검단산", "모란", "신림", "고속터미널"}
    for h in hs:
        if h["station"] in pick:
            for o in h["options"]:
                if o["boarding"] in ("olympicpark", "bangi", "jamsil"):
                    print(h["station"], "←", o["boarding"], o["lastDeparture"], o["rideMin"], "분", o["route"], "확정" if o["exact"] else "추정")
