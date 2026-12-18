"use client";
import type { Ev } from "./types";
import { dday } from "./calc";
import { actions, useMounted, useStore } from "./store";

export const VENUE_POS: Record<string, { lat: number; lng: number }> = { "KSPO DOME": { lat: 37.5194, lng: 127.1273 }, "고척스카이돔": { lat: 37.4982, lng: 126.8671 } };

/** 기본 공연: 사흘 이상 남은 가장 가까운 KSPO DOME 공연(= D-3 예보를 받을 시점의 공연) */
export function defaultEvent(events: Ev[], now: Date | null): Ev {
  const up = events.filter((e) => e.kind === "upcoming" && e.venue === "KSPO DOME");
  if (now) {
    const a = up.find((e) => dday(e.date, now) >= 3) ?? up.find((e) => dday(e.date, now) >= 0);
    if (a) return a;
  }
  return up.find((e) => e.date >= "2026-12-22") ?? up[0] ?? events[0];
}
export function useEvent(events: Ev[], opts: { kspoOnly?: boolean; upcomingOnly?: boolean; /** upcomingOnly여도 볼 수 있는 지난 행사 종류(프로야구 지난 경기) */ pastTypes?: string[]; /** 리포트: 이미 지난 공연도 계속 본다 */ keepPast?: boolean } = {}) {
  const st = useStore();
  const mounted = useMounted();
  const now = mounted ? new Date() : null;
  let ev = events.find((e) => e.id === st.eventId);
  const asked = ev;
  if (ev && !opts.keepPast && ev.kind === "upcoming" && now && dday(ev.date, now) < 0) ev = undefined;
  if (ev && ((opts.kspoOnly && ev.venue !== "KSPO DOME") || (opts.upcomingOnly && ev.kind !== "upcoming" && !opts.pastTypes?.includes(ev.type ?? "")))) ev = undefined;
  /** 고른 공연을 이 화면에서 볼 수 없어 다른 공연으로 바꿔 보여 줄 때, 원래 고른 공연 */
  const swappedFrom = mounted && asked && !ev ? asked : undefined;
  return { ev: ev ?? defaultEvent(events, now), swappedFrom, now, mounted, setEvent: (id: string) => actions.set({ eventId: id }) };
}
