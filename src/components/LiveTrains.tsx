"use client";
import { useState } from "react";

type Arrivals = { station: string; at: string; trains: { line: string; to: string; msg: string; sec: number; last: boolean }[] };

/** 공연장 앞 역에 지금 들어오는 열차(실시간). 호출 한도가 작아 스스로 받아 오지 않고, 누를 때만 한 번 받는다 */
export default function LiveTrains({ station, line, toward, className = "" }: { station: string; /** 내 귀가 경로의 노선(숫자)과 다음 역: 주면 그 방향 열차만 보인다 */ line?: string; toward?: string; className?: string }) {
  const [d, setD] = useState<Arrivals | null>(null);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState("");
  const key = `${station}|${line ?? ""}`;
  const load = async () => {
    setBusy(true);
    try {
      const r = await fetch(`/api/subway?station=${encodeURIComponent(station)}${line ? `&line=${line}` : ""}`, { cache: "no-store" });
      setD(r.ok ? ((await r.json()) as Arrivals) : null);
    } catch { setD(null); } finally { setAsked(key); setBusy(false); }
  };
  const shown = asked === key ? d : null;
  const mine = shown ? (line ? shown.trains.filter((t) => t.line === `${line}호선`) : shown.trains) : [];
  const dir = toward ? mine.filter((t) => t.to.includes(`${toward}방면`)) : mine;
  const trains = dir.length ? dir : mine;
  return (
    <div className={className}>
      <p className="flex items-center gap-2 text-[13px] font-bold">
        <span className="min-w-0">{station}역 {line ? `${line}호선 ` : ""}실시간 열차{toward && dir.length > 0 ? ` · ${toward} 방면` : ""}{shown?.at && <span className="num ml-1.5 text-[11px] font-semibold text-ink-3">{shown.at} 기준</span>}</span>
        <button type="button" onClick={load} disabled={busy} className="ml-auto inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-night-3 px-3 text-[12px] font-bold text-ink-2 disabled:opacity-60"><span className={busy ? "inline-block animate-spin" : "inline-block"} aria-hidden>↻</span>{busy ? "받는 중" : asked === key ? "새로고침" : "지금 열차 보기"}</button>
      </p>
      {asked === key && trains.length === 0 && <p className="mt-1 text-[12px] text-ink-3">지금 들어오는 열차 정보가 없습니다.</p>}
      {trains.length > 0 && (
        <ul className="mt-1.5 divide-y divide-line border-y border-line">
          {trains.slice(0, 4).map((t, i) => (
            <li key={i} className="flex items-center gap-2 py-2 text-[13px]">
              <span className="w-11 shrink-0 font-bold text-navy">{t.line}</span>
              <span className="min-w-0 flex-1 truncate text-ink-2">{t.to}{t.last && <b className="ml-1.5 text-pink-2">막차</b>}</span>
              <span className="num shrink-0 font-bold">{t.sec > 0 ? `${Math.max(1, Math.round(t.sec / 60))}분 뒤` : t.msg}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 text-[11px] text-ink-3">서울시 지하철 실시간 도착정보 · 누를 때만 받아 옵니다</p>
    </div>
  );
}
