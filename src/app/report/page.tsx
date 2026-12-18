import ReportView from "@/components/ReportView";
import { getAudience, getEvents, getForecasts, getLive, getPrep, getShops } from "@/lib/server-data";

export const metadata = { title: "D+1 리포트 — 프로젝트180" };
export default function Page() {
  const events = getEvents().filter((e) => e.venue === "KSPO DOME");
  const ids = new Set(events.map((e) => e.id));
  const fc = getForecasts();
  const shops = getShops();
  const openCount = Object.values(shops.pilotArea.stats).reduce((a, s) => a + s.openCount, 0);
  return <ReportView events={events} forecasts={fc.forecasts.filter((f) => ids.has(f.eventId))} validation={fc.validation} shops={shops.items} openCount={openCount} night={getPrep().dongStats} live={getLive().items} estFemale={Object.fromEntries(getAudience().items.filter((a) => a.inferred.femalePct !== undefined).map((a) => [a.eventId, a.inferred.femalePct!]))} />;
}
