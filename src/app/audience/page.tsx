import AudienceView from "@/components/AudienceView";
import { getEats, getEvents, getForecasts, getGocheokShops, getPosters, getShops } from "@/lib/server-data";

export const metadata = { title: "귀갓길 가게 고르기 — 프로젝트180" };
export default function Page() {
  const shops = getShops();
  const g = getGocheokShops();
  // 다가오는 공연(두 공연장) + 프로야구는 다음 시즌 일정이 나오기 전이라 지난 경기 기록
  const events = getEvents().filter((e) => (e.kind === "upcoming" && (e.venue === "KSPO DOME" || !!g)) || (!!g && e.type === "baseball"));
  const venues = {
    "KSPO DOME": { shops: shops.items, stations: shops.pilotArea.stations, transit: "/data/transit.json" },
    ...(g ? { "고척스카이돔": { shops: g.items, stations: g.pilotArea.stations, transit: "/data/transit-gocheok.json" } } : {}),
  };
  const crowd: Record<string, number[]> = {};
  // 끝난 뒤 1·2·3번째 시간에 공연장 동네를 떠나는 이동이 평소의 몇 배인지(과거 공연 평균)
  for (const f of getForecasts().forecasts) { const m = [0, 1, 2].map((k) => { const o = f.outflow.find((x) => x.offset === k); return o?.usual && o.usual >= 20 ? (o.usual + o.value) / o.usual : 0; }); if (m.every((x) => x > 0)) crowd[f.eventId] = m; }
  // 길목 역이 있는 동네에 그 공연 끝난 뒤 첫 한 시간 동안 늘어나는 도착(건): 덜 붐비는 역을 고르는 데 쓴다
  const dongOf: Record<string, string> = {};
  for (const s of [...shops.items, ...(g?.items ?? [])]) if (s.via) dongOf[s.via.station] = s.dong;
  const midCrowd: Record<string, Record<string, number>> = {};
  for (const f of getForecasts().forecasts) {
    if (!f.hourly) continue;
    const i0 = Math.max(0, f.outflow.findIndex((o) => o.offset === 0));
    // 예보에 없는 동네는 비워 둔다(0건으로 넣으면 '한산'으로 잘못 읽힌다)
    midCrowd[f.eventId] = Object.fromEntries(Object.entries(dongOf).filter(([, d]) => f.hourly?.[d]?.[i0] !== undefined).map(([st, d]) => [st, Math.max(0, Math.round(f.hourly![d][i0]))]));
  }
  return <AudienceView midCrowd={midCrowd} events={events} venues={venues} crowd={crowd} posters={getPosters()} eats={getEats()} />;
}
