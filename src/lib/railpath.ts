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

/** 막차 계산이 만든 경로 글("5호선 → 군자 환승 → 7호선" 등)을 역 순서로 푼다 */
export function routeLegs(net: RailNet, from: string, to: string, route: string): Leg[] | null {
  const direct = route.match(/^(\d)호선 직통$/);
  const xfer = route.match(/^(\d)호선 → (.+) 환승 → (\d)호선$/);
  const same = route.match(/^(\d)호선 → (.+)에서 뒤 열차로 갈아타기$/);
  const parts: [string, string, string][] = direct ? [[direct[1], from, to]] : xfer ? [[xfer[1], from, xfer[2]], [xfer[3], xfer[2], to]] : same ? [[same[1], from, same[2]], [same[1], same[2], to]] : [];
  if (parts.length === 0) return null;
  const legs: Leg[] = [];
  for (const [line, a, b] of parts) { const stops = linePath(net, line, a, b); if (!stops) return null; legs.push({ line, stops }); }
  return legs;
}
