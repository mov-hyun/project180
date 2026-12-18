import AudienceView from "@/components/AudienceView";
import { getEvents, getForecasts, getShops } from "@/lib/server-data";

export const metadata = { title: "귀갓길 가게 고르기 — 프로젝트180" };
export default function Page() {
  const shops = getShops();
  const events = getEvents().filter((e) => e.kind === "upcoming" && e.venue === "KSPO DOME");
  const crowd: Record<string, number[]> = {};
  // 끝난 뒤 1·2·3번째 시간에 공연장 동네를 떠나는 이동이 평소의 몇 배인지(과거 공연 평균)
  for (const f of getForecasts().forecasts) { const m = [0, 1, 2].map((k) => { const o = f.outflow.find((x) => x.offset === k); return o?.usual && o.usual >= 20 ? (o.usual + o.value) / o.usual : 0; }); if (m.every((x) => x > 0)) crowd[f.eventId] = m; }
  return <AudienceView events={events} shops={shops.items} stations={shops.pilotArea.stations} crowd={crowd} />;
}
