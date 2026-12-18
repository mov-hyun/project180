"""관객 화면이 귀가 경로를 지도에 그릴 때 쓰는 노선망: 역 좌표(서울시 역사마스터 OA-21232)와 노선별 이웃 역(첫차·막차 시간표 OA-15492에서 만든 노선망)."""
import json
from common import CACHE, now_iso, read_json, write_json
import transit


def build():
    edges, lines_of = transit.build(graph_only=True)
    pos = {}
    for r in json.loads((CACHE / "stations.json").read_text(encoding="utf-8"))["rows"]:
        try:
            pos.setdefault(transit.norm(r["BLDN_NM"]), [round(float(r["LAT"]), 5), round(float(r["LOT"]), 5)])
        except (ValueError, KeyError):
            continue
    for k, v in read_json("routes.json")["stations"].items():
        pos.setdefault(k, [round(v[0], 5), round(v[1], 5)])
    lines = {}
    for (ln, _d), e in edges.items():
        s = lines.setdefault(str(ln), set())
        for (a, b) in e:
            if a in pos and b in pos:
                s.add(tuple(sorted((a, b))))
    used = {x for s in lines.values() for ab in s for x in ab}
    out = {"generatedAt": now_iso(), "source": "서울시 역사마스터(OA-21232) × 서울교통공사 첫차·막차 시간표(OA-15492)",
           "stations": {k: pos[k] for k in sorted(used)}, "lines": {k: sorted(map(list, v)) for k, v in sorted(lines.items())}}
    write_json("railnet.json", out)
    return {"stations": len(used), "missing": sorted(s for s in lines_of if s not in pos)[:20], "edges": {k: len(v) for k, v in out["lines"].items()}}


if __name__ == "__main__":
    print(json.dumps(build(), ensure_ascii=False))
