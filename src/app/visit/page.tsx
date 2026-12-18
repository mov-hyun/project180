import { Suspense } from "react";
import { venueOf } from "@/lib/venue";
import VisitView from "@/components/VisitView";
import { getAllShopItems, getEvents } from "@/lib/server-data";

export const metadata = { title: "방문 확인 — 프로젝트180" };
export default function Page() {
  const events = getEvents().filter((e) => e.kind === "upcoming" || e.type === "baseball").map((e) => ({ venue:e.venue, id: e.id, artist: e.type === "baseball" ? e.title : e.artist, date: e.date, weekday: e.weekday, game: e.type === "baseball" }));
  const shops = getAllShopItems().map((s) => ({ venue:venueOf(s), id: s.id, name: s.name, category: s.category, dong: s.dong, dongName: s.dongName, ticket: s.seed.registered ? s.seed.ticketSet : undefined }));
  return <Suspense fallback={<p className="p-4 text-sm text-ink-3">불러오는 중…</p>}><VisitView events={events} shops={shops} /></Suspense>;
}
