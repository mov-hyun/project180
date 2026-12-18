import ForecastView from "@/components/ForecastView";
import { getAudience, getEvents, getForecasts, getPrep, getRoutes, getShops } from "@/lib/server-data";

export default function Page() {
  const fc = getForecasts();
  const shops = getShops();
  const openCount = Object.values(shops.pilotArea.stats).reduce((a, s) => a + s.openCount, 0);
  return <ForecastView events={getEvents()} forecasts={fc.forecasts} validation={fc.validation} audience={getAudience().items} pilot={{ openCount, night: getPrep().dongStats }} routes={getRoutes()} />;
}
