import ForecastView from "@/components/ForecastView";
import { getAudience, getEvents, getForecasts, getLive, getPrep, getPosters, getRoutes, getShops, getAllShopItems, getGocheokShops, getTransit, getGocheokTransit } from "@/lib/server-data";
import { expEnd, planFor, toMin } from "@/lib/calc";
import { demoId, venueOf } from "@/lib/venue";

export default function Page() {
  const fc = getForecasts();
  const shops = getShops();
  const openCount = Object.values(shops.pilotArea.stats).reduce((a, s) => a + s.openCount, 0);
  const events = getEvents();
  const demoShops = getAllShopItems().filter(s=>s.id===demoId(venueOf(s))).flatMap(s=>{
    const venue=venueOf(s);
    const seoulEast=venue==="KSPO DOME";
    const stations=(seoulEast?shops:getGocheokShops())?.pilotArea.stations;
    const homeName=seoulEast?"남위례":"강남";
    const home=(seoulEast?getTransit():getGocheokTransit()).homes.find(h=>h.station===homeName);
    if(!home||!stations)return [];
    return events.filter(e=>e.kind==="upcoming"&&e.venue===venue).flatMap(e=>{
      const plan=planFor({...e,durationMin:expEnd(e)-toMin(e.start)},s,home,stations,"24:00");
      if(!plan||plan.stayMin<45||toMin(s.closesAt)-plan.arriveShop>=45)return [];
      return [{ eventId:e.id,id:s.id,name:s.name,dong:s.dong,venue,home:homeName,closesAt:s.closesAt,extendedUntil:"24:00",min:4,arrive:plan.arriveShop,after:plan.stayMin }];
    });
  });
  return <ForecastView live={Object.fromEntries(Object.entries(getLive().items).map(([k, v]) => [k, v.holdUntil !== null && v.holdUntil < v.to ? v.holdUntil : null]))} demoShops={demoShops} posters={getPosters()} events={events} forecasts={fc.forecasts} validation={fc.validation} audience={getAudience().items} pilot={{ openCount, night: getPrep().dongStats }} routes={getRoutes()} />;
}
