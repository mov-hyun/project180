import MerchantView from "@/components/MerchantView";
import { getAudience, getEvents, getForecasts, getPosters, getPrep, getRoutes, getAllShopItems } from "@/lib/server-data";

export const metadata = { title: "사장님 준비 — 프로젝트180" };
export default function Page() {
  const events = getEvents().filter((e) => e.kind === "upcoming");
  const ids = new Set(events.map((e) => e.id));
  return (
    <MerchantView events={events} forecasts={getForecasts().forecasts.filter((f) => ids.has(f.eventId))}
      audience={getAudience().items.filter((a) => ids.has(a.eventId))} prep={getPrep().items.filter((p) => ids.has(p.eventId))} shops={getAllShopItems()} routes={getRoutes()} posters={getPosters()} />
  );
}
