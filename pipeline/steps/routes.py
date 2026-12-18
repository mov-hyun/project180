"""routes.json: 예보한 동별 증가 이동을 실제 지하철 노선(1~9호선)의 가장 빠른 경로에 얹는다.
- 생활이동(OA-22300)은 출발·도착 동만 있고 탄 수단은 없다. 그래서 건수는 수단을 가리지 않은 값이고,
  경로는 "지하철로 간다면 지나는 길"이다(운행 시간: 첫차·막차 시간표 OA-15492, 역 좌표: 역사마스터 OA-21232).
- 공연장에서 걸어서 25분 안이거나 걷는 편이 빠른 동은 '걸어서', 도착 동 1.2km 안에 1~9호선 역이 없으면 '그 밖'."""
from __future__ import annotations
import heapq, json, math
from collections import defaultdict
from shapely.geometry import Point, shape
from common import CACHE, VENUES, dong_names, now_iso, read_json, write_json
import transit

XFER, WALK_M_PER_MIN, DETOUR = 5.0, 75.0, 1.3
BOARD_R, ALIGHT_R, WALK_MAX = 1500, 1200, 25


def dist_m(a, b, c, d):
    x = (d - b) * math.cos(math.radians((a + c) / 2)) * 111320
    return math.hypot(x, (c - a) * 110540)


def walk_min(m):
    return m * DETOUR / WALK_M_PER_MIN


ROUTE_LINE = {"경부선": 1, "경인선": 1, "경원선": 1, "장항선": 1, "일산선": 3, "과천선": 4, "안산선": 4, "진접선": 4, "별내선": 8}


def station_xy(lines_of):
    """역 좌표. 이름이 같은 다른 노선 역(예: 5호선 양평과 경의중앙선 양평)이 섞이지 않게 호선이 맞는 행만 쓴다."""
    rows = json.loads((CACHE / "stations.json").read_text(encoding="utf-8"))
    acc = defaultdict(list)
    for r in rows["rows"]:
        route = r["ROUTE"] or ""
        ln = ROUTE_LINE.get(route) or (int(route[0]) if route[:1].isdigit() and "호선" in route else None)
        try:
            acc[(transit.norm(r["BLDN_NM"]), ln)].append((float(r["LAT"]), float(r["LOT"])))
        except (TypeError, ValueError):
            pass
    out = {}
    for st, lns in lines_of.items():
        pts = [q for ln in lns for q in acc.get((st, ln), [])]
        if pts:
            out[st] = (sum(a for a, _ in pts) / len(pts), sum(b for _, b in pts) / len(pts))
    return out, rows["fetchedAt"]


def build():
    edges, lines_of = transit.build(graph_only=True)
    xy, fetched = station_xy(lines_of)
    adj = defaultdict(list)  # (역, 호선) -> [((역, 호선), 분)]
    for (ln, _d), e in edges.items():
        for (a, b), w in e.items():
            if a in xy and b in xy:
                adj[(a, ln)].append(((b, ln), w))
    nodes = set(adj) | {v for vs in adj.values() for v, _ in vs}
    by_st = defaultdict(set)
    for st, ln in nodes:
        by_st[st].add(ln)
    for st, lns in by_st.items():
        for x in lns:
            for y in lns:
                if x != y:
                    adj[(st, x)].append(((st, y), XFER))

    g = json.loads((CACHE / "hjd.geojson").read_text(encoding="utf-8"))
    polys, cent = {}, {}
    for f in g["features"]:
        if f["properties"].get("sidonm") != "서울특별시":
            continue
        code = f["properties"]["adm_cd2"][:8]
        geom = shape(f["geometry"])
        polys[code] = geom
        c = geom.representative_point()
        cent[code] = (c.y, c.x)
    names = dong_names()
    st_dong = {}
    for st, (la, lo) in xy.items():
        if st in by_st:
            pt = Point(lo, la)
            st_dong[st] = next((c for c, poly in polys.items() if poly.contains(pt)), None)

    # 시내버스: 공연장 앞(600m 안) 정류소를 지나는 노선과 정류소 좌표(서울시 노선·정류장마스터 OA-21233·21230·21231, 경기버스정보)
    bus_path = CACHE / "bus.json"
    bus = json.loads(bus_path.read_text(encoding="utf-8")) if bus_path.exists() else {"venueRoutes": {}, "stops": []}
    bus_lines, bus_dongs, bus_meta = {}, {}, {}
    for vk, rts in bus["venueRoutes"].items():
        v = VENUES[vk]
        geo, hit, meta = [], defaultdict(set), []
        for r in rts:
            stops = sorted(r["stops"], key=lambda s: s["seq"])
            # 공연장 앞(600m 안) 정류소의 순번들: 그 뒤에 서는 정류소만 '타고 갈 수 있는 곳'으로 본다
            vseq = [s["seq"] for s in stops if dist_m(v["lat"], v["lng"], s["lat"], s["lng"]) <= 600]
            lines, run, reach, label = [], [], {}, None
            for s in stops:
                d = dist_m(v["lat"], v["lng"], s["lat"], s["lng"])
                if d <= 7000:
                    run.append([round(s["lat"], 5), round(s["lng"], 5)])
                else:
                    if len(run) > 1:
                        lines.append(run)
                    run = []
                before = [q for q in vseq if q < s["seq"]]
                if not before:
                    continue
                n = s["seq"] - max(before)
                if label is None and 1800 <= d <= 3500:
                    label = [round(s["lat"], 5), round(s["lng"], 5)]
                pt = Point(s["lng"], s["lat"])
                for c, poly in polys.items():
                    if abs(cent[c][0] - s["lat"]) < 0.03 and abs(cent[c][1] - s["lng"]) < 0.03 and poly.contains(pt):
                        if n <= 15:
                            hit[c].add(r["routeNo"])
                        if n < reach.get(c, 999):
                            reach[c] = n
                        break
            if len(run) > 1:
                lines.append(run)
            geo.append({"no": r["routeNo"], "lines": lines, "label": label})
            meta.append({"no": r["routeNo"], "type": r.get("type") or "", "stop": r["nearStop"],
                         "walkMin": round(walk_min(r["nearWalkM"])), "reach": reach})
        bus_lines[v["name"]] = geo
        bus_dongs[v["name"]] = hit
        bus_meta[v["name"]] = meta

    pred = read_json("_pred.json")
    events = {e["id"]: e for e in read_json("events.json")["events"]}
    venue_of = {v["name"]: v for v in VENUES.values()}
    sets, by_event, sig_of = {}, {}, {}
    for eid, p in pred.items():
        v = venue_of[events[eid]["venue"]]
        sig = json.dumps([v["name"], sorted(p.items())], ensure_ascii=False)
        if sig in sig_of:
            by_event[eid] = sig_of[sig]
            continue
        # 공연장에서 걸어갈 수 있는 역에서 출발하는 가장 빠른 경로
        best, prev, pq = {}, {}, []
        for st in by_st:
            m = dist_m(v["lat"], v["lng"], *xy[st])
            if m <= BOARD_R:
                for ln in by_st[st]:
                    best[(st, ln)] = walk_min(m)
                    heapq.heappush(pq, (best[(st, ln)], st, ln))
        while pq:
            c, st, ln = heapq.heappop(pq)
            if c > best.get((st, ln), 1e9):
                continue
            for nx, w in adj[(st, ln)]:
                if c + w < best.get(nx, 1e9):
                    best[nx] = c + w
                    prev[nx] = (st, ln)
                    heapq.heappush(pq, (c + w, nx[0], nx[1]))
        seg, alight, board, dongs = defaultdict(float), defaultdict(float), defaultdict(float), {}
        passing = defaultdict(float)  # 역을 지나가는(내리지 않는) 이동
        tot = {"walk": 0.0, "rail": 0.0, "other": 0.0}
        for code, val in p.items():
            if code not in cent:
                tot["other"] += val
                continue
            la, lo = cent[code]
            wk = walk_min(dist_m(v["lat"], v["lng"], la, lo))
            cand = []
            for st in by_st:
                m = dist_m(la, lo, *xy[st])
                if m <= ALIGHT_R:
                    for ln in by_st[st]:
                        if (st, ln) in best:
                            cand.append((best[(st, ln)] + walk_min(m), st, ln, walk_min(m)))
            if wk <= WALK_MAX or (cand and wk <= min(cand)[0]):
                tot["walk"] += val
                dongs[code] = {"mode": "walk", "min": round(wk)}
                continue
            if not cand:
                tot["other"] += val
                dongs[code] = {"mode": "other"}
                continue
            total, st, ln, last_walk = min(cand)
            path = [(st, ln)]
            while path[-1] in prev:
                path.append(prev[path[-1]])
            path.reverse()
            tot["rail"] += val
            board[path[0][0]] += val
            alight[st] += val
            lines, xfers = [path[0][1]], []
            for (a, la_), (b, lb_) in zip(path, path[1:]):
                if a == b:
                    lines.append(lb_)
                    xfers.append(a)
                else:
                    seg[(a, b, la_)] += val
                    if b != st:
                        passing[b] += val
            dongs[code] = {"mode": "rail", "min": round(total), "ride": round(best[(st, ln)] - best[path[0]]),
                           "board": path[0][0], "station": st, "lines": lines, "xfers": xfers,
                           "stationWalk": round(last_walk)}
        # 경로 위 동네: 그 동 안의 역을 지나가는 이동(가장 큰 역 기준)과 내리는 이동
        along = defaultdict(lambda: {"pass": 0.0, "alight": 0.0, "stations": []})
        for st in set(passing) | set(alight):
            d = st_dong.get(st)
            if not d:
                continue
            a = along[d]
            a["alight"] += alight.get(st, 0)
            if passing.get(st, 0) > a["pass"]:
                a["pass"] = passing[st]
            a["stations"].append((passing.get(st, 0) + alight.get(st, 0), st))
        # 출발 방향별 묶음: 타는 역에서 갈라지는 첫 구간마다, 가장 많이 가는 길을 따라가며 큰 역 이름을 붙인다
        nxt = defaultdict(list)
        for (a, b, ln), f in seg.items():
            nxt[a].append((f, b, ln))
        branches = []
        for bs in board:
            for f0, b, ln in sorted(nxt[bs], reverse=True):
                chain, cur, seen = [b], b, {bs, b}
                while True:
                    cands = [(f, x, l) for f, x, l in nxt[cur] if x not in seen and f >= f0 * 0.3]
                    if not cands:
                        break
                    _, cur, _l = max(cands)
                    chain.append(cur)
                    seen.add(cur)
                hubs = [x for x in chain if len(by_st[x]) >= 2][:2] or chain[-1:]
                branches.append({"board": bs, "line": ln, "first": b, "toward": hubs, "flow": round(f0),
                                 "boardWalk": round(walk_min(dist_m(v["lat"], v["lng"], *xy[bs])))})
        cut = max(5, max(seg.values(), default=0) * 0.01)
        used = {s for (a, b, _), f in seg.items() if f >= cut for s in (a, b)}
        for c, d in dongs.items():  # 공연장 앞에서 타면 그 동네에 서는 버스(번호순 4개까지)
            nos = sorted(bus_dongs.get(v["name"], {}).get(c, ()))
            if nos and d["mode"] != "other":
                d["bus"] = nos[:4]
        key = f"r{len(sets) + 1}"
        sets[key] = {
            "venue": v["name"],
            "total": {k: round(x) for k, x in tot.items()},
            "branches": sorted(branches, key=lambda x: -x["flow"]),
            # 공연장 앞에서 타는 버스: 그 버스가 서는 동네 중 예상 이동이 큰 곳(정류장 수는 공연장 앞 정류소부터)
            "bus": sorted(({"no": bm["no"], "type": bm["type"], "stop": bm["stop"], "walkMin": bm["walkMin"],
                            "dongs": [{"dong": c, "name": names.get(c, (c, ""))[0], "stops": n, "value": round(p[c])}
                                      for c, n in sorted(bm["reach"].items(), key=lambda kv: -p.get(kv[0], 0))
                                      if p.get(c, 0) >= 5 and c != v["dong"] and n <= 15][:4]}
                           for bm in bus_meta.get(v["name"], [])),
                          key=lambda x: -sum(d["value"] for d in x["dongs"]))[:8],
            "segs": [[a, b, ln, round(f)] for (a, b, ln), f in sorted(seg.items(), key=lambda kv: -kv[1]) if f >= cut],
            "stops": {s: [round(passing.get(s, 0)), round(alight.get(s, 0))] for s in sorted(used)},
            "dongs": {c: d for c, d in dongs.items() if p[c] >= 15 and d["mode"] != "other"},
            "along": [{"dong": d, "name": names.get(d, (d, ""))[0], "gu": names.get(d, (d, ""))[1], "pass": round(a["pass"]),
                       "alight": round(a["alight"]), "stations": [s for _, s in sorted(a["stations"], reverse=True)[:3]]}
                      for d, a in sorted(along.items(), key=lambda kv: (-kv[1]["pass"], -kv[1]["alight"])) if a["pass"] + a["alight"] >= 20 and d != v["dong"]][:14],
        }
        sig_of[sig] = key
        by_event[eid] = key
    st_used = {s for r in sets.values() for s in r["stops"]}
    out = {"generatedAt": now_iso(), "stationsFetchedAt": fetched,
           "source": "수도권 생활이동(OA-22300) 예보 × 서울교통공사 첫차·막차 시간표(OA-15492) × 서울시 역사마스터(OA-21232)",
           "notice": "이동 건수는 수단을 가리지 않은 값이고, 경로는 지하철(1~9호선)로 간다면 가장 빠른 길에 얹은 추정입니다.",
           "stations": {s: [round(xy[s][0], 5), round(xy[s][1], 5)] for s in sorted(st_used)},
           "bus": bus_lines, "busFetchedAt": bus.get("fetchedAt"),
           "sets": sets, "byEvent": by_event}
    write_json("routes.json", out)
    # 가게마다 가장 가까운 버스 정류소와 걷는 시간
    if bus["stops"]:
        shops = read_json("shops.json")
        for s in shops["items"]:
            m, st = min((dist_m(s["lat"], s["lng"], b["lat"], b["lng"]), b) for b in bus["stops"])
            s["nearBus"] = {"name": st["name"], "walkMin": max(1, round(walk_min(m))), "routes": len(st["routes"])}
        write_json("shops.json", shops)
    return out


if __name__ == "__main__":
    o = build()
    print(len(o["sets"]), "sets", len(o["stations"]), "stations")
