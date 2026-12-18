import ForecastView from "@/components/ForecastView";
import { getAudience, getEvents, getForecasts, getLive, getPrep, getPosters, getRoutes, getShops } from "@/lib/server-data";
import { seedMin } from "@/lib/agg";

export default function Page() {
  const fc = getForecasts();
  const shops = getShops();
  const openCount = Object.values(shops.pilotArea.stats).reduce((a, s) => a + s.openCount, 0);
  // 첫 화면 예시: 공연장 근처 가상 상점 중 '몇 명 모이면 연장'을 걸어 둔 곳
  const demoShops = shops.items.filter((s) => !s.via && s.seed.registered && s.seed.extendedUntil).map((s) => ({ id: s.id, name: s.name, closesAt: s.closesAt, extendedUntil: s.seed.extendedUntil!, walk: s.walkMinFromVenue, min: seedMin(s) }));
  return <ForecastView live={Object.fromEntries(Object.entries(getLive().items).map(([k, v]) => [k, v.holdUntil !== null && v.holdUntil < v.to ? v.holdUntil : null]))} demoShops={demoShops} posters={getPosters()} events={getEvents()} forecasts={fc.forecasts} validation={fc.validation} audience={getAudience().items} pilot={{ openCount, night: getPrep().dongStats }} routes={getRoutes()} />;
}
