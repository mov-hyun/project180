import { Suspense } from "react";
import PosterView from "@/components/PosterView";
import { getShops } from "@/lib/server-data";

export const metadata = { title: "매장 QR 포스터 — 프로젝트180" };
export default function Page() {
  return <Suspense fallback={null}><PosterView shops={getShops().items.map((s) => ({ id: s.id, name: s.name }))} /></Suspense>;
}
