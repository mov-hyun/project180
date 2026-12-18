"use client";
import { useSyncExternalStore } from "react";

export type Reg = { eventId: string; shopId: string; extendedUntil: string; takeoutQty: number; specialMenu: string; /** 대표 메뉴 가격대 */ price: string; /** 대표 메뉴 */ mainMenu?: string; foreignMenu: boolean; minPeople?: number; /** 공연 티켓을 보여 주면 주는 것 */ ticketSet?: string; /** 사장님이 올린 음식 사진(줄인 JPEG data URL, 이 기기에만 저장) */ photo?: string; at: number };
export type Sel = { id: string; code: string; eventId: string; shopId: string; home: string; mode: "식사" | "포장"; people?: number; arriveAt?: number; at: number; visitedAt?: number };
export type Visit = { id: string; eventId: string; shopId: string; selId: string | null; at: number };
export type State = { v: 1; eventId?: string; shopId?: string; home?: string; /** 지하철이 아닌 귀가 수단: 타는 곳과 차 시각(분, 자정 넘으면 1440+) */ via?: { mode: "train" | "express" | "bus"; hub: string; dep?: number }; dong?: string; alertDongs?: string[]; regs: Reg[]; sels: Sel[]; visits: Visit[] };

const KEY = "p180:v1";
const EMPTY: State = { v: 1, regs: [], sels: [], visits: [] };
let mem: State = EMPTY;
let loaded = false;
let persistent = true;
const subs = new Set<() => void>();

function read() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const p = raw ? JSON.parse(raw) : null;
    mem = p && p.v === 1 && Array.isArray(p.regs) && Array.isArray(p.sels) && Array.isArray(p.visits) ? p : EMPTY;
  } catch { persistent = false; }
}
function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  read();
  window.addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) { read(); subs.forEach((f) => f()); } });
}
function save(next: State) {
  mem = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { persistent = false; }
  subs.forEach((f) => f());
}
export function getState(): State { load(); return mem; }
export const isPersistent = () => persistent;
export function useStore(): State {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getState, () => EMPTY);
}
/** 서버 렌더와 첫 클라이언트 렌더를 맞추기 위한 마운트 여부 */
export function useMounted() {
  return useSyncExternalStore(() => () => {}, () => true, () => false);
}
const uid = () => Math.random().toString(36).slice(2, 10);
export const actions = {
  set(patch: Partial<State>) { save({ ...getState(), ...patch }); },
  register(r: Omit<Reg, "at">) {
    const s = getState();
    save({ ...s, regs: [...s.regs.filter((x) => !(x.eventId === r.eventId && x.shopId === r.shopId)), { ...r, at: Date.now() }] });
  },
  select(x: Omit<Sel, "id" | "code" | "at">): Sel {
    const s = getState();
    const dup = s.sels.find((y) => y.eventId === x.eventId && y.shopId === x.shopId);
    if (dup) return dup;
    const sel: Sel = { ...x, id: uid(), code: String(Math.floor(100000 + Math.random() * 900000)), at: Date.now() };
    save({ ...s, sels: [...s.sels, sel] });
    return sel;
  },
  cancel(selId: string) { const s = getState(); save({ ...s, sels: s.sels.filter((x) => x.id !== selId || x.visitedAt) }); },
  /** 방문 확인. 사전 선택이 있으면 그 선택에 1회만 연결, 없으면 현장 방문으로 1회 기록 */
  visit(eventId: string, shopId: string): { kind: "linked" | "walkin" | "duplicate" } {
    const s = getState();
    const sel = s.sels.find((x) => x.eventId === eventId && x.shopId === shopId);
    if (s.visits.some((v) => v.eventId === eventId && v.shopId === shopId)) return { kind: "duplicate" };
    const v: Visit = { id: uid(), eventId, shopId, selId: sel ? sel.id : null, at: Date.now() };
    save({ ...s, visits: [...s.visits, v], sels: s.sels.map((x) => (sel && x.id === sel.id ? { ...x, visitedAt: v.at } : x)) });
    return { kind: sel ? "linked" : "walkin" };
  },
  reset() { save({ ...EMPTY }); },
};
