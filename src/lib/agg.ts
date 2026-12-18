import type { Ev, Shop } from "./types";
import type { State } from "./store";
import { dday, expEnd, toMin } from "./calc";

export type Slot = { t: number; n: number };
export type ShopAgg = {
  shop: Shop; closed: boolean; lastOrderLead?: number; registered: boolean; local: boolean; extendedUntil?: string; takeoutQty?: number; specialMenu?: string; foreignMenu?: boolean;
  /** 대표 메뉴와 가격대 */ mainMenu?: string; price?: string; /** 공연 티켓을 보여 주면 주는 것 */ ticketSet?: string; /** 음식 사진. photoExample이면 업종별 예시 사진 */ photo?: string; photoExample: boolean;
  /** 미리 고른 관객(명) */ preselect: number; /** 방문 인원(명): QR 한 번에 미리 알린 일행 수만큼 */ linked: number; walkin: number; mine: number;
  /** QR 확인 건수(건). 시연용 기록은 한 건에 2~3명으로 잡는다 */ scans: number;
  /** 연장영업 최소 인원(0 = 조건 없음) */ minPeople: number; confirmed: boolean; waiting: boolean; manual: boolean; need: number; slots: Slot[];
};
const FOOD: Record<string, string> = { 한식: "hansik", 분식: "bunsik", "치킨·호프": "hof", 일식: "ilsik", "카페·디저트": "cafe", 양식: "yangsik" };
const hash = (id: string) => [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
/** 시연용 가상 상점의 최소 인원: 다섯 곳 중 한 곳은 아직 모으는 중으로 둔다 */
export function seedMin(shop: Shop) {
  const r = hash(shop.id) % 5;
  return r === 0 ? 30 : r === 4 ? 0 : r === 3 ? 8 : 4;
}
const SHAPE = [0.3, 0.26, 0.18, 0.12, 0.09, 0.05];
const round10 = (m: number) => Math.round(m / 10) * 10;
/** 가게 도착 예상 시각(분): 종료 + 퇴장 15분 + 도보 */
export const arrival = (ev: Ev, shop: Shop) => expEnd(ev) + 15 + (shop.via?.travelMin ?? shop.walkMinFromVenue);
export const arriveAt = (ev: Ev, shop: Shop) => round10(arrival(ev, shop));

/** 집계 = 시드(시연용, 2026년 이후 공연에만) + 이 기기 기록. 방문 시드는 공연일이 지났을 때만 더한다. */
export function aggregate(ev: Ev, shops: Shop[], st: State, now: Date, assumeHappened = false) {
  const seeded = ev.kind === "upcoming";
  const happened = assumeHappened || dday(ev.date, now) < 0;
  const rows: ShopAgg[] = shops.map((shop) => {
    const reg = st.regs.find((r) => r.eventId === ev.id && r.shopId === shop.id);
    const base = arriveAt(ev, shop);
    // 시연용 등록은 관객이 마감 20분 전까지 도착할 수 있는 공연에만 붙인다
    const seedReg = !reg && seeded && shop.seed.registered && arrival(ev, shop) <= toMin(shop.seed.extendedUntil ?? shop.closesAt) - 20;
    const sels = st.sels.filter((s) => s.eventId === ev.id && s.shopId === shop.id);
    const vis = st.visits.filter((v) => v.eventId === ev.id && v.shopId === shop.id);
    const seedPeople = seedReg ? shop.seed.preselect : 0;
    const people = seedPeople + sels.reduce((a, s) => a + (s.people ?? 1), 0);
    const minPeople = reg ? reg.minPeople ?? 0 : seedReg ? seedMin(shop) : 0;
    const by = new Map<number, number>();
    const lastSlot = toMin(reg?.extendedUntil ?? (seedReg ? shop.seed.extendedUntil : undefined) ?? shop.closesAt) - 20;
    const shape = SHAPE.filter((_, i) => i === 0 || base + i * 10 <= lastSlot);
    const wsum = shape.reduce((a, w) => a + w, 0) || 1;
    let left = seedPeople;
    shape.forEach((w, i) => { const n = i === shape.length - 1 ? left : Math.min(left, Math.round((seedPeople * w) / wsum)); left -= n; if (n > 0) by.set(base + i * 10, n); });
    for (const s of sels) { const t = round10(s.arriveAt ?? base); by.set(t, (by.get(t) ?? 0) + (s.people ?? 1)); }
    const registered = !!reg || seedReg;
    const waiting = !reg?.closedAt && !!reg?.manual && !reg.lockedAt && minPeople > 0 && people >= minPeople;
    const confirmed = registered && !reg?.closedAt && (!!reg?.lockedAt || (!waiting && people >= minPeople));
    const usableUntil = confirmed ? reg?.extendedUntil ?? shop.seed.extendedUntil ?? shop.closesAt : shop.closesAt;
    // 미확정 가게는 평소 마감까지만. 실제 방문 시연과 별개로 시드도 같은 시간 제약을 지킨다.
    const minutes = toMin(usableUntil) - arrival(ev, shop);
    const canVisit = shop.stayOptions.some(o => (o.type !== "포장" || !!shop.seed.takeoutQty) && o.minutes <= minutes)
      || (!!shop.seed.takeoutQty && minutes >= 10);
    const seedVisits = seedReg && confirmed && happened && canVisit ? Math.min(shop.seed.visits, seedPeople) : 0;
    const example = !reg && seedReg && shop.seed.specialMenu && (shop.photo ?? FOOD[shop.category]) ? `/food/${shop.photo ?? FOOD[shop.category]}.webp` : undefined;
    return {
      shop, closed: !!reg?.closedAt, registered, lastOrderLead: reg?.lastOrderLead, local: !!reg,
      extendedUntil: reg?.extendedUntil ?? (seedReg ? shop.seed.extendedUntil : undefined),
      takeoutQty: reg?.takeoutQty ?? (seedReg ? shop.seed.takeoutQty : undefined),
      specialMenu: reg?.specialMenu ?? (seedReg ? shop.seed.specialMenu : undefined),
      foreignMenu: reg?.foreignMenu,
      mainMenu: reg?.mainMenu || shop.mainMenu?.name, price: reg?.price || shop.mainMenu?.price,
      ticketSet: reg ? reg.ticketSet || undefined : seedReg ? shop.seed.ticketSet : undefined,
      photo: reg?.photo ?? example, photoExample: !reg?.photo && !!example,
      preselect: people, mine: sels.length,
      linked: seedVisits + vis.filter((v) => v.selId).reduce((a, v) => a + (sels.find((s) => s.id === v.selId)?.people ?? 1), 0),
      walkin: vis.filter((v) => !v.selId).length,
      scans: (seedVisits ? Math.max(1, Math.round(seedVisits / 2.4)) : 0) + vis.length,
      minPeople, confirmed, waiting, manual: !!reg?.manual, need: Math.max(0, minPeople - people),
      slots: [...by.entries()].sort((a, b) => a[0] - b[0]).map(([t, n]) => ({ t, n })),
    };
  });
  const sum = (f: (r: ShopAgg) => number) => rows.reduce((a, r) => a + f(r), 0);
  const preselect = sum((r) => r.preselect), linked = sum((r) => r.linked);
  const reg = rows.filter((r) => r.registered);
  return { rows, total: { shops: rows.length, registered: reg.length, confirmed: reg.filter((r) => r.confirmed).length, preselect, linked, walkin: sum((r) => r.walkin), scans: sum((r) => r.scans), conv: preselect > 0 ? linked / preselect : null, happened, seeded } };
}
