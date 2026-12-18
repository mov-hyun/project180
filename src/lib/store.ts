"use client";
import type { Assumptions } from "./strategy";
import { useSyncExternalStore } from "react";

export type ClosingRecord={orders:number;gross:number;extra:number;margin:number};
export type Reg = { eventId: string; shopId: string; extendedUntil: string; takeoutQty: number; specialMenu: string; /** 대표 메뉴 가격대 */ price: string; /** 대표 메뉴 */ mainMenu?: string; foreignMenu: boolean; minPeople?: number; closing?: ClosingRecord; lastOrderLead?: number; model?: Assumptions; manual?: boolean; closedAt?: number; lockedAt?: number; /** 공연 티켓을 보여 주면 주는 것 */ ticketSet?: string; /** 사장님이 올린 음식 사진(줄인 JPEG data URL, 이 기기에만 저장) */ photo?: string; at: number };
export type Sel = { id: string; code: string; eventId: string; shopId: string; home: string; mode: "식사" | "포장"; people?: number; arriveAt?: number; at: number; visitedAt?: number; /** 시연용 선주문 결제 수단과 금액 */ pay?: string; amount?: number; /** 관객이 공연장을 나왔다고 알린 시각 */ leftAt?: number };
export type Visit = { id: string; eventId: string; shopId: string; selId: string | null; at: number };
export type State = { v: 1; eventId?: string; shopId?: string; home?: string; /** 지하철이 아닌 귀가 수단: 타는 곳과 차 시각(분, 자정 넘으면 1440+) */ guide?: { eventId: string; shopId: string }; via?: { mode: "train" | "express" | "bus"; hub: string; dep?: number }; dong?: string; alertDongs?: string[]; regs: Reg[]; sels: Sel[]; visits: Visit[] };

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
    const same=(x:{eventId:string;shopId:string})=>x.eventId===r.eventId && x.shopId===r.shopId;
    const earlier=s.regs.find(same);
    const at=Date.now();
    const people=s.sels.filter(same).reduce((n,x)=>n+(x.people??1),0);
    const lockedAt=earlier?.lockedAt ?? ((!r.manual || !r.minPeople) && people >= (r.minPeople??0) ? at : undefined);
    save({ ...s, regs: [...s.regs.filter(x=>!same(x)), { ...r, closing:earlier?.closing, lockedAt, at }] });
  },
  recordClosing(eventId:string,shopId:string,closing:ClosingRecord|undefined){
    const s=getState();
    save({...s,regs:s.regs.map(r=>r.eventId===eventId && r.shopId===shopId ? {...r,closing}:r)});
  },
  close(eventId:string,shopId:string){
    const s=getState();
    save({...s,regs:s.regs.map(r=>r.eventId===eventId && r.shopId===shopId ? {...r,closedAt:Date.now()}:r)});
  },
  confirm(eventId: string, shopId: string) {
    const s = getState();
    const interested = s.sels.filter(x => x.eventId === eventId && x.shopId === shopId).reduce((n, x) => n + (x.people ?? 1), 0);
    save({ ...s, regs: s.regs.map(r => r.eventId === eventId && r.shopId === shopId && !r.closedAt && interested >= (r.minPeople ?? 0)
      ? { ...r, lockedAt: r.lockedAt ?? Date.now() } : r) });
  },
  select(x: Omit<Sel, "id" | "code" | "at">): Sel | undefined {
    const s = getState();
    const dup = s.sels.find((y) => y.eventId === x.eventId && y.shopId === x.shopId);
    if (dup) return dup;
    const pending=s.sels.find(y=>y.eventId===x.eventId&&!y.visitedAt);
    if(pending)return pending;
    if(s.regs.some(r=>r.shopId===x.shopId&&r.eventId===x.eventId&&r.closedAt)||s.visits.some(v=>v.eventId===x.eventId&&v.shopId===x.shopId))return;
    const sel: Sel = { ...x, id: uid(), code: String(Math.floor(100000 + Math.random() * 900000)), at: Date.now() };
    const sels = [...s.sels, sel];
    const interested = sels.filter(y => y.eventId === x.eventId && y.shopId === x.shopId).reduce((n,y) => n + (y.people ?? 1), 0);
    // 점주가 등록 시 자동 확정에 동의한 경우에만 도달 시각을 저장한다. 취소해도 유지한다.
    const regs = s.regs.map(r => r.eventId === x.eventId && r.shopId === x.shopId && !r.manual && !r.lockedAt && interested >= (r.minPeople ?? 0)
      ? { ...r, lockedAt: sel.at } : r);
    save({ ...s, sels, regs, eventId: x.eventId, shopId: x.shopId });
    return sel;
  },
  /** 관객의 출발 알림: 가게가 이때부터 조리한다 */
  left(selId: string) { const s = getState(); save({ ...s, sels: s.sels.map((x) => x.id === selId && !x.leftAt ? { ...x, leftAt: Date.now() } : x) }); },
  cancel(selId: string) { const s = getState(); save({ ...s, sels: s.sels.filter((x) => x.id !== selId || x.visitedAt) }); },
  /** 방문 확인. 사전 선택이 있으면 그 선택에 1회만 연결, 없으면 현장 방문으로 1회 기록 */
  visit(eventId: string, shopId: string): { kind: "linked" | "walkin" | "duplicate" | "pending" } {
    const s = getState();
    const sel = s.sels.find((x) => x.eventId === eventId && x.shopId === shopId);
    if (s.visits.some((v) => v.eventId === eventId && v.shopId === shopId)) return { kind: "duplicate" };
    const reg=s.regs.find(r=>r.shopId===shopId&&r.eventId===eventId);
    if(reg && (reg.closedAt || (!reg.lockedAt && (reg.minPeople??0)>0 && (reg.manual || (sel?.people??0)<(reg.minPeople??0)))))return {kind:"pending"};
    const v: Visit = { id: uid(), eventId, shopId, selId: sel ? sel.id : null, at: Date.now() };
    save({ ...s, visits: [...s.visits, v], sels: s.sels.map((x) => (sel && x.id === sel.id ? { ...x, visitedAt: v.at } : x)) });
    return { kind: sel ? "linked" : "walkin" };
  },
  reset() { save({ ...EMPTY }); },
};
