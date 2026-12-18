import { Suspense } from "react";
import PosterView from "@/components/PosterView";
import { venueOf } from "@/lib/venue";
import { getAllShopItems, getEvents } from "@/lib/server-data";

export const metadata = { title: "매장 QR 포스터 — 프로젝트180" };
export default function Page() {
  return <Suspense fallback={null}><PosterView events={getEvents().map(e=>({id:e.id,venue:e.venue, date:e.date, artist:e.type==="baseball"?e.title:e.artist, start:e.start}))} shops={getAllShopItems().map((s) => ({ id: s.id, name: s.name,venue:venueOf(s) }))} /></Suspense>;
}
