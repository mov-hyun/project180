import "server-only";
import fs from "node:fs";
import path from "node:path";
import { expEnd } from "./calc";
import type { Audience, DongStat, Ev, Forecast, LivePop, Meta, Prep, Routes, ShopsFile, Transit, Validation } from "./types";

function read<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "data", name), "utf-8")) as T;
}
export const getEvents = () => read<{ events: Ev[] }>("events.json").events;
/** 예보 숫자는 '끝난 뒤 첫 한 시간'으로 맞춰 만든 값이라 끝나는 시각에 따라 시간대만 옮겨진다.
 *  다가오는 공연은 앵콜 포함 예상 종료(비공식 기록)가 있으면 그 시각 기준으로 시간대를 잡는다 */
export const getForecasts = () => {
  const file = read<{ validation: Validation; forecasts: Forecast[] }>("forecasts.json");
  const evs = new Map(getEvents().map((e) => [e.id, e]));
  return { ...file, forecasts: file.forecasts.map((f) => {
    const ev = evs.get(f.eventId);
    const h = ev && ev.kind === "upcoming" ? Math.ceil(expEnd(ev) / 60) : f.window.startHour;
    return h === f.window.startHour ? f : { ...f, window: { startHour: h, endHour: h + 1, label: `${h % 24}~${(h + 1) % 24 || 24}시`, officialStartHour: f.window.startHour } };
  }) };
};
export const getAudience = () => read<{ model: string; checkSummary: { checked: number; matched: number }; items: Audience[] }>("audience.json");
export const getLive = () => read<{ source: string; items: Record<string, LivePop> }>("live.json");
export const getPrep = () => read<{ dongStats: Record<string, DongStat>; items: Prep[] }>("prep.json");
export const getShops = () => read<ShopsFile>("shops.json");
export const getGocheokTransit = () => read<Transit>("transit-gocheok.json");
export const getTransit = () => read<Transit>("transit.json");
export const getRoutes = () => read<Routes>("routes.json");
export const getMeta = () => read<Meta>("meta.json");

type MlMethod = { key: string; label: string; days: number; meanHits60: number; meanHitsNaive: number; meanAbsOutflowError: number; meanAbsDongError: number; fallbackDays: number };
type WxGroup = { label: string; days: number; medianTotal: number | null; scoredDays: number; meanHits: number | null; meanHitsNaive: number | null };
export type MlSummary = { nPast?: number; nEval?: number; features?: number; methods?: MlMethod[]; importance?: { label: string; value: number }[];
  attendance?: { kind: string; n: number; pearson: number; spearman: number; per1000: number }[]; weather?: { source: string; rule: string; groups: WxGroup[] } };
export const getMl = (): MlSummary => { try { return read<MlSummary>("ml.json"); } catch { return {}; } };

/** 예매처가 공개한 공연 포스터 주소(그림은 저장하지 않는다) */
export const getPosters = (): Record<string, { url: string; page: string; from: string }> => { try { return read<{ items: Record<string, { url: string; page: string; from: string }> }>("posters.json").items; } catch { return {}; } };

/** 실제 음식점이 몰린 곳(서울시 인허가 자료 집계). 없으면 화면에서 숨긴다 */
export const getEats = () => { try { return read<import("@/components/EatsStrip").Eats>("eats.json"); } catch { return null; } };

/** 고척스카이돔용 가게(공연장 근처 + 길목 역). 관객 화면에서 공연장에 따라 골라 쓴다 */
export const getGocheokShops = (): ShopsFile | null => { try { return read<ShopsFile>("shops-gocheok.json"); } catch { return null; } };
/** 모든 공연장의 가게(방문 확인·추천처럼 가게 번호로 찾는 곳) */
export const getAllShopItems = () => [...getShops().items, ...(getGocheokShops()?.items ?? [])];

export type Tuning = { samples: number; before: number; venues: Record<string, number>; artists: number; labels: number; testDays: number; testRange: string; methods: { key: string; label: string; hits: number; flowErr: number | null }[]; rolling: { days: number; tuned: number; mean: number }; curtain?: { clocks: number; withEncore: number; time: { key: string; label: string; n: number; mae: number; hourHit: number }[]; area: { key: string; label: string; n: number; hits: number }[]; rail?: { n: number; years: string; l5: { up: number; med: number }; l9: { up: number; med: number }; both: number } } };
/** 자료를 넓혀 다시 한 학습 시험 결과(예보 방식은 그대로) */
export const getTuning = (): Tuning | null => { try { return read<Tuning>("tuning.json"); } catch { return null; } };
