/** 귀가 경로를 지도에 그리기 위한 노선망(public/data/railnet.json) */
export type RailNet = { stations: Record<string, [number, number]>; lines: Record<string, [string, string][]> };
export type Leg = { line: string; stops: string[] };

/** 한 노선 안에서 a → b 로 가는 역 순서(가지가 있는 노선도 찾는다) */
function linePath(net: RailNet, line: string, a: string, b: string): string[] | null {
  const adj = new Map<string, string[]>();
  for (const [x, y] of net.lines[line] ?? []) { (adj.get(x) ?? adj.set(x, []).get(x)!).push(y); (adj.get(y) ?? adj.set(y, []).get(y)!).push(x); }
  if (!adj.has(a) || !adj.has(b)) return null;
  const prev = new Map<string, string | null>([[a, null]]);
  const q = [a];
  while (q.length) {
    const u = q.shift()!;
    if (u === b) break;
    for (const v of adj.get(u) ?? []) if (!prev.has(v)) { prev.set(v, u); q.push(v); }
  }
  if (!prev.has(b)) return null;
  const out: string[] = [];
  for (let u: string | null = b; u; u = prev.get(u) ?? null) out.unshift(u);
  return out;
}

/** 막차 계산이 만든 경로 글("5호선 → 군자 환승 → 7호선", "1호선 → 노량진 환승 → 9호선 → 고속터미널 환승 → 3호선" 등)을 역 순서로 푼다 */
export function routeLegs(net: RailNet, from: string, to: string, route: string): Leg[] | null {
  const tok = route.split(" → ");
  const parts: [string, string, string][] = [];
  let line = tok[0].match(/^(\d)호선( 직통)?$/)?.[1], at = from;
  if (!line) return null;
  for (let i = 1; i < tok.length; i++) {
    const same = tok[i].match(/^(.+)에서 뒤 열차로 갈아타기$/), x = tok[i].match(/^(.+) 환승$/), next = tok[i + 1]?.match(/^(\d)호선$/)?.[1];
    if (same) { parts.push([line, at, same[1]]); at = same[1]; }
    else if (x && next) { parts.push([line, at, x[1]]); at = x[1]; line = next; i++; }
    else return null;
  }
  parts.push([line, at, to]);
  const legs: Leg[] = [];
  for (const [l, a, b] of parts) { const stops = linePath(net, l, a, b); if (!stops) return null; legs.push({ line: l, stops }); }
  return legs;
}
