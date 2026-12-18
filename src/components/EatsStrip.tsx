"use client";
import { useState } from "react";

export type EatPlace = { id: string; name: string; lat: number; lng: number; radius: number; total: number; night: number; byCat: Record<string, number> };
export type Eats = { source: { name: string; fetchedAt: string; rule: string }; places: EatPlace[] };
/** 귀갓길 역마다 붙는 정보: 그 동네 도착 예보(건), 거기서 집까지(분), 지금 갈 수 있는 참여 가게 수, 내 경로 위에 있는지 */
export type StopInfo = { inc?: number; toHome?: number; shops?: number; onPath?: boolean };
const level = (inc?: number): "한산" | "보통" | "붐빔" | null => (inc === undefined ? null : inc >= 80 ? "붐빔" : inc >= 30 ? "보통" : "한산");
const TONE = { 한산: "bg-mint-tint text-mint", 보통: "bg-night-3 text-ink-2", 붐빔: "bg-pink-tint text-pink-2" };

/** 식당이 많고 덜 붐비는 순으로 매긴 점수(0~1.1). 화면과 지도 이름표가 같은 순서를 쓴다 */
export function rankStops(eats: Eats, ids: string[], info: Record<string, StopInfo>) {
  const rows = eats.places.filter((p) => ids.includes(p.id) && p.total > 0);
  const max = Math.max(1, ...rows.map((p) => p.total));
  return rows.map((p) => { const x = info[p.id] ?? {}; const lv = level(x.inc); return { p, x, lv, score: Math.log(p.total + 1) / Math.log(max + 1) - (lv === "붐빔" ? 0.5 : lv === "보통" ? 0.15 : 0) + (x.onPath ? 0.1 : 0) }; })
    .sort((a, b) => b.score - a.score || b.p.total - a.p.total);
}

/** 어느 역에서 내릴까: 실제 영업 중인 음식점 수(서울시 인허가 자료)와 그 동네 도착 예보를 같이 보고 순서를 매긴다 */
export default function EatsStrip({ eats, ids, info = {}, title = "어디에 식당이 몰려 있나", className = "" }: { eats: Eats; /** 보여 줄 곳: near, mid:역이름 */ ids: string[]; info?: Record<string, StopInfo>; title?: string; className?: string }) {
  const [all, setAll] = useState(false);
  const rows = rankStops(eats, ids, info);
  if (rows.length === 0) return null;
  const max = Math.max(...rows.map((r) => r.p.total));
  const shown = all ? rows : rows.slice(0, 4);
  return (
    <div className={className}>
      <p className="flex flex-wrap items-baseline gap-x-2"><b className="text-[15px] font-bold">{title}</b><span className="text-[12px] text-ink-3">식당 많고 덜 붐비는 순 · 실제 영업 중인 음식점 수</span></p>
      <ol className="mt-1.5 divide-y divide-line border-y border-line">
        {shown.map(({ p, x, lv }, i) => {
          const cats = Object.entries(p.byCat).filter(([c]) => c !== "기타").slice(0, 3);
          return (
            <li key={p.id} className="py-2.5">
              <p className="flex items-baseline gap-2">
                <span className={`num w-4 shrink-0 text-[12px] font-bold ${i === 0 ? "text-mint" : "text-ink-3"}`}>{i + 1}</span>
                <b className="min-w-0 truncate text-[14px] font-bold">{p.name}</b>
                {i === 0 && <span className="shrink-0 rounded-full bg-mint px-2 py-0.5 text-[11px] font-bold text-white">추천</span>}
                {lv && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${TONE[lv]}`}>{lv}</span>}
                <span className={`num ml-auto shrink-0 font-extrabold ${i === 0 ? "text-[19px] text-mint" : "text-[15px]"}`}>{p.total.toLocaleString("ko-KR")}곳</span>
              </p>
              <div className="ml-6 mt-1 h-1.5 rounded-full bg-night-3"><div className={`h-1.5 rounded-full ${i === 0 ? "bg-mint" : "bg-ink-3"}`} style={{ width: `${Math.max(4, (p.total / max) * 100)}%` }} /></div>
              <p className="num ml-6 mt-1 truncate text-[12px] text-ink-3">{[x.toHome !== undefined ? `집까지 ${x.toHome}분` : "", x.shops ? `참여 가게 ${x.shops}곳` : "", cats.map(([c, n]) => `${c} ${n}`).join(" · ")].filter(Boolean).join(" · ")}</p>
            </li>
          );
        })}
      </ol>
      {rows.length > 4 && <button type="button" onClick={() => setAll(!all)} className="mt-1 min-h-[40px] text-[13px] font-bold text-navy">{all ? "접기" : `${rows.length - 4}곳 더 보기`}</button>}
      <p className="text-[11px] leading-4 text-ink-3">음식점 수: 서울시 음식점 인허가 자료 · {eats.source.rule} · 수집 {eats.source.fetchedAt.slice(0, 10)} · 한산·보통·붐빔: 그 동네 도착 예보 · 지도의 보라색 번짐이 식당이 몰린 자리</p>
    </div>
  );
}
