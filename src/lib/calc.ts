import type { DowKey, Ev, Home, Shop, Station } from "./types";

export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
export const fmtMin = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;
/** 자정을 넘긴 시각은 "24:10"처럼 적는다 → 화면에는 "0:10(다음 날)" 대신 "00:10"으로 */
export const fmtClock = (m: number) => fmtMin(m);

const HOLIDAYS = new Set(["2026-12-25", "2027-01-01", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09"]);
export function dowKey(ev: Ev): DowKey {
  if (ev.weekday === "일" || HOLIDAYS.has(ev.date)) return "holiday";
  if (ev.weekday === "토") return "saturday";
  return "weekday";
}
export function endMin(ev: Ev) { return toMin(ev.start) + (ev.durationMin ?? 150); }
/** 앵콜로 늦게 끝날 가능성: 같은 가수의 지난 공연 기록 중 이번 공지(추정) 길이보다 길었던 횟수 */
export function encoreOdds(ev: Ev) { const e = ev.encore; return e && e.over !== undefined ? `지난 ${e.n}회 중 ${e.over}회 늦게 끝남` : e ? `비공식 추정 · ${e.n}회 기록` : ""; }
const hm = (m: number) => `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}`;
/** 지난 기록의 공연 길이 범위 */
/** 예상 종료가 어디서 나왔는지 한 줄 */
export function encoreBasis(ev: Ev) { const e = ev.encore; return !e ? "" : e.by === "model" ? `종료 기록 136건 학습 · 이 가수 ${e.n}회` : `비공식 추정 · ${e.n}회 기록`; }
export function encoreRange(ev: Ev) { const e = ev.encore; return e && e.minMin !== undefined && e.maxMin !== undefined ? (e.minMin === e.maxMin ? hm(e.minMin) : `${hm(e.minMin)}~${hm(e.maxMin)}`) : ""; }
/** 관객이 실제로 나올 것으로 보는 시각: 앵콜 포함 예상 종료가 공식(추정) 종료보다 늦으면 그 시각 */
export function expEnd(ev: Ev) { const e = endMin(ev); return ev.encore && ev.encore.endMin > e ? ev.encore.endMin : e; }

export function walkMin(aLat: number, aLng: number, bLat: number, bLng: number) {
  const p = Math.PI / 180;
  const x = (bLng - aLng) * p * Math.cos(((aLat + bLat) / 2) * p);
  const y = (bLat - aLat) * p;
  return Math.max(2, Math.round((Math.hypot(x, y) * 6371000 * 1.3) / 75));
}

export type StayPlan = {
  station: Station; lastDeparture: number; route: string; exact: boolean; rideMin: number;
  arriveShop: number; leaveBy: number; /** 가게에서 일어날 시각 = min(막차 역산, 가게 마감) */ leaveShop: number; closeMin: number; stayMin: number; walkToStation: number;
};
/** 가게 하나에 대해: 퇴장(종료+15분) → 가게 도착 → (머무름) → 역까지 도보 → 막차 10분 전 승강장 */
export function planFor(ev: Ev, shop: Shop, home: Home, stations: Station[], closeAt: string, rules = { exitBufferMin: 15, safetyMarginMin: 10 }): StayPlan | null {
  const dk = dowKey(ev);
  const end = endMin(ev);
  let best: StayPlan | null = null;
  for (const o of home.options) {
    const st = stations.find((s) => s.id === o.boarding);
    if (!st) continue;
    const last = toMin(o.lastDeparture[dk]);
    const w = o.walkMin ?? walkMin(shop.lat, shop.lng, st.lat, st.lng);
    const arrive = end + rules.exitBufferMin + shop.walkMinFromVenue;
    const leaveBy = last - rules.safetyMarginMin - w;
    const close = toMin(closeAt);
    const stay = Math.min(leaveBy, close) - arrive;
    const plan: StayPlan = { station: st, lastDeparture: last, route: o.route, exact: o.exact, rideMin: o.rideMin, arriveShop: arrive, leaveBy, leaveShop: Math.min(leaveBy, close), closeMin: close, stayMin: stay, walkToStation: w };
    if (!best || plan.leaveBy > best.leaveBy) best = plan;
  }
  return best;
}
/** 귀갓길 길목 가게: 퇴장 → 지하철로 길목 역 → 가게 → (머무름) → 길목 역에서 집 방향 막차 10분 전 승강장 */
export function planMid(ev: Ev, shop: Shop, home: Home, closeAt: string, rules = { exitBufferMin: 15, safetyMarginMin: 10 }): StayPlan | null {
  const v = shop.via;
  const m = v && home.mid?.[v.station];
  if (!v || !m) return null;
  const last = toMin(m[{ weekday: 0, saturday: 1, holiday: 2 }[dowKey(ev)]] as string);
  const arrive = endMin(ev) + rules.exitBufferMin + v.travelMin;
  const leaveBy = last - rules.safetyMarginMin - shop.walkMinToStation;
  const close = toMin(closeAt);
  return { station: { id: `mid:${v.station}`, name: v.station, lines: [], lat: v.lat, lng: v.lng }, lastDeparture: last, route: m[4], exact: false, rideMin: m[3],
    arriveShop: arrive, leaveBy, leaveShop: Math.min(leaveBy, close), closeMin: close, stayMin: Math.min(leaveBy, close) - arrive, walkToStation: shop.walkMinToStation };
}
/** 공연 후 골목에서 쓸 수 있는 전체 시간(퇴장 완료 ~ 가장 늦은 탑승역 막차 10분 전) */
export function budgetMin(ev: Ev, home: Home, rules = { exitBufferMin: 15, safetyMarginMin: 10 }) {
  const dk = dowKey(ev);
  const last = Math.max(...home.options.map((o) => toMin(o.lastDeparture[dk])));
  return last - rules.safetyMarginMin - (endMin(ev) + rules.exitBufferMin);
}
export function dday(dateStr: string, now: Date) {
  const d = new Date(dateStr + "T00:00:00+09:00").getTime();
  const t = new Date(now.toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }) + "T00:00:00+09:00").getTime();
  return Math.round((d - t) / 86400000);
}
export const md = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

/** 쉬운 말 시각: 22 → "밤 10시" */
export function kHour(h: number) {
  const x = ((h % 24) + 24) % 24;
  if (x === 0) return "밤 12시";
  if (x < 6) return `새벽 ${x}시`;
  if (x < 12) return `오전 ${x}시`;
  if (x === 12) return "낮 12시";
  if (x < 18) return `오후 ${x - 12}시`;
  if (x < 21) return `저녁 ${x - 12}시`;
  return `밤 ${x - 12}시`;
}
export function kClock(min: number) { const m = Math.round(min) % 60; return `${kHour(Math.floor(min / 60))}${m ? ` ${m}분` : ""}`; }
export const kDate = (date: string, weekday?: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일${weekday ? `(${weekday})` : ""}`;
/** 받침에 따라 으로/로 */
export function ro(word: string) {
  const c = word.charCodeAt(word.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return /[1378]$/.test(word) ? "으로" : "로";
  const jong = (c - 0xac00) % 28;
  return jong === 0 || jong === 8 ? "로" : "으로";
}

/** 평소 대비 배수. 평소값이 작으면(20건 미만) 배수가 부풀려 보이므로 null → 화면은 늘어난 건수만 적는다 */
export function mult(usual: number | undefined, value: number) {
  if (usual === undefined || usual < 20) return null;
  return (usual + value) / usual;
}
export const fmtMult = (m: number) => `${m >= 10 ? Math.round(m) : m.toFixed(1)}배`;
