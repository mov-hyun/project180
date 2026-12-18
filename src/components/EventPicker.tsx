"use client";
import { useMemo, useState } from "react";
import type { Ev } from "@/lib/types";
import { dday, endMin, fmtMin, kClock, toMin } from "@/lib/calc";

type Kind = "upcoming" | "past";
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const ym = (d: string) => d.slice(0, 7);
const ymLabel = (k: string) => `${k.slice(0, 4)}년 ${Number(k.slice(5, 7))}월`;
const short = (v: string) => (v === "고척스카이돔" ? "고척돔" : v);
const SITE: [string, string][] = [["ksponco.or.kr", "올림픽공원 공식 안내"], ["sisul.or.kr", "고척스카이돔 공식 안내"], ["ticket.melon.com", "멜론티켓"], ["nol.yanolja.com", "NOL 티켓"], ["world.nol.com", "NOL 티켓"], ["weverse.io", "위버스 공지"], ["ticketlink.co.kr", "티켓링크"], ["nuggets.kr", "너겟"], ["jype.com", "소속사 공지"]];
const siteName = (url: string) => { try { const h = new URL(url).hostname; return SITE.find(([k]) => h.endsWith(k))?.[1] ?? h.replace(/^www\./, ""); } catch { return "공연 안내"; } };
const span = (e: Ev) => `${e.start}~${fmtMin(endMin(e))}`;

/** 공연 고르기: 종류(다가오는 공연 / 2024년 채점) → 공연장 → 달력에서 공연 있는 날만 누른다 */
export default function EventPicker({ events, current, now, onPick, allowPast = true, kspoOnly = false, keepPast = false }: { events: Ev[]; current: Ev; now: Date | null; onPick: (id: string) => void; allowPast?: boolean; kspoOnly?: boolean; /** 리포트: 이미 지난 공연도 고를 수 있게 */ keepPast?: boolean }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const [venue, setVenue] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);

  const pool = useMemo(() => events.filter((e) => (!kspoOnly || e.venue === "KSPO DOME") && (e.kind === "past" ? allowPast : keepPast || !now || dday(e.date, now) >= 0)), [events, kspoOnly, allowPast, keepPast, now]);
  const k: Kind = kind ?? current.kind;
  const venues = useMemo(() => [...new Set(pool.map((e) => e.venue))], [pool]);
  const list = pool.filter((e) => e.kind === k && (!venue || e.venue === venue));
  const months = [...new Set(list.map((e) => ym(e.date)))].sort();
  const m = month && months.includes(month) ? month : months.includes(ym(current.date)) ? ym(current.date) : months[0];
  const byDay = new Map<string, Ev[]>();
  for (const e of list) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const count = (kk: Kind) => pool.filter((e) => e.kind === kk).length;

  const left = now && current.kind === "upcoming" ? dday(current.date, now) : null;
  const pick = (id: string) => { onPick(id); setOpen(false); setDay(null); };
  const tapDay = (d: string) => { const evs = byDay.get(d) ?? []; if (evs.length === 1) pick(evs[0].id); else setDay(d); };

  // 달력 칸: 앞쪽 빈칸 + 날짜
  let cells: (string | null)[] = [];
  if (m) {
    const [y, mo] = [Number(m.slice(0, 4)), Number(m.slice(5, 7))];
    const first = new Date(y, mo - 1, 1).getDay(), days = new Date(y, mo, 0).getDate();
    cells = [...Array<null>(first).fill(null), ...Array.from({ length: days }, (_, i) => `${m}-${String(i + 1).padStart(2, "0")}`)];
  }
  const today = now ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}` : "";
  const mi = m ? months.indexOf(m) : -1;
  const dayEvents = day ? byDay.get(day) ?? [] : [];

  return (
    <div>
      <p className="label">공연 고르기</p>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="field mt-1.5 flex h-auto min-h-[60px] w-full items-center gap-3 py-2.5 text-left">
        <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-navy text-white"><b className="num text-[11px] font-bold leading-3 opacity-80">{Number(current.date.slice(5, 7))}월</b><b className="num text-[15px] font-black leading-5">{Number(current.date.slice(8, 10))}</b></span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[15px] leading-6">{current.artist}</b>
          <span className="block truncate text-[13px] text-ink-2">{current.kind === "past" ? `${current.date.slice(0, 4)}년 · ` : ""}{current.weekday}요일 · {short(current.venue)}{left !== null ? (left === 0 ? " · 오늘" : ` · ${left}일 뒤`) : " · 예보 채점"}</span>
        </span>
        <span className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[13px] font-bold text-navy">{open ? "닫기" : "바꾸기"}</span>
      </button>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[13px] text-ink-2">
        <span><b className="text-ink">{kClock(toMin(current.start))} 시작 → {kClock(endMin(current))}{current.endAssumed ? "쯤 끝" : " 끝"}</b>{current.endAssumed ? " (종료는 추정)" : ""}</span>
        {current.sources.slice(0, 2).map((x) => <a key={x.url} href={x.url} target="_blank" rel="noreferrer" className="inline-flex min-h-[32px] items-center font-semibold text-navy underline-offset-2 hover:underline">{siteName(x.url)} ↗</a>)}
      </p>

      {open && (
        <div className="card rise mt-2 p-4">
          {allowPast && count("past") > 0 && (
            <div role="tablist" aria-label="공연 종류" className="grid grid-cols-2 gap-1 rounded-2xl bg-night-3 p-1">
              {([["upcoming", "다가오는 공연", "예보 보기"], ["past", "2024년 공연", "예보가 맞았는지 보기"]] as [Kind, string, string][]).map(([kk, a, b]) => (
                <button key={kk} type="button" role="tab" aria-selected={k === kk} onClick={() => { setKind(kk); setMonth(null); setDay(null); }} className={`min-h-[56px] rounded-xl px-2 py-1.5 text-center ${k === kk ? "bg-white shadow-sm" : "text-ink-2"}`}>
                  <b className="block text-[14px] leading-5">{a} <span className="num text-ink-3">{count(kk)}</span></b><span className="block text-[12px] leading-4 text-ink-3">{b}</span>
                </button>
              ))}
            </div>
          )}
          {venues.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {[null, ...venues].map((v) => <button key={v ?? "all"} type="button" aria-pressed={venue === v} onClick={() => { setVenue(v); setMonth(null); setDay(null); }} className="chip min-h-[44px] px-4 text-[14px]">{v ? short(v) : "전체"}</button>)}
            </div>
          )}

          {m ? (
            <>
              <div className="mt-4 flex items-center justify-between">
                <button type="button" aria-label="이전 달" disabled={mi <= 0} onClick={() => { setMonth(months[mi - 1]); setDay(null); }} className="flex h-11 w-11 items-center justify-center rounded-full bg-night-3 text-[17px] font-black disabled:opacity-30">‹</button>
                <b className="num text-[16px] font-black">{ymLabel(m)}</b>
                <button type="button" aria-label="다음 달" disabled={mi >= months.length - 1} onClick={() => { setMonth(months[mi + 1]); setDay(null); }} className="flex h-11 w-11 items-center justify-center rounded-full bg-night-3 text-[17px] font-black disabled:opacity-30">›</button>
              </div>
              <div className="mt-2 grid grid-cols-7 text-center text-[12px] font-bold text-ink-3">{DOW.map((d, i) => <span key={d} className={i === 0 ? "text-warn" : ""}>{d}</span>)}</div>
              <div className="mt-1 grid grid-cols-7 gap-y-1">
                {cells.map((d, i) => {
                  if (!d) return <span key={`x${i}`} />;
                  const evs = byDay.get(d);
                  const n = Number(d.slice(8, 10));
                  const sel = d === current.date && evs?.some((e) => e.id === current.id);
                  if (!evs) return <span key={d} className={`num flex h-11 items-center justify-center text-[14px] text-ink-3/60 ${d === today ? "font-black text-ink-2 underline decoration-2 underline-offset-4" : ""}`}>{n}</span>;
                  const allGocheok = evs.every((e) => e.venue !== "KSPO DOME");
                  return (
                    <button key={d} type="button" onClick={() => tapDay(d)} aria-pressed={!!sel} aria-label={`${Number(d.slice(5, 7))}월 ${n}일, ${evs.map((e) => `${e.artist} ${short(e.venue)}`).join(", ")}`} className="flex h-11 items-center justify-center">
                      <span className={`num relative flex h-10 w-10 items-center justify-center rounded-full text-[15px] font-black ${sel ? "bg-amber text-white ring-2 ring-navy" : day === d ? "bg-navy-2 text-white" : allGocheok ? "border-2 border-navy bg-white text-navy" : "bg-navy text-white"}`}>
                        {n}{evs.length > 1 && <i className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber text-[10px] font-black not-italic text-white">{evs.length}</i>}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-2">
                <span className="flex items-center gap-1.5"><i className="inline-block h-3.5 w-3.5 rounded-full bg-navy" />{venues.length > 1 ? "KSPO DOME 공연" : "공연 있는 날"}</span>
                {venues.length > 1 && <span className="flex items-center gap-1.5"><i className="inline-block h-3.5 w-3.5 rounded-full border-2 border-navy bg-white" />고척돔 공연</span>}
                <span className="flex items-center gap-1.5"><i className="inline-block h-3.5 w-3.5 rounded-full bg-amber ring-2 ring-navy" />지금 보는 공연</span>
              </p>

              {dayEvents.length > 1 && (
                <ul className="mt-3 space-y-1.5">
                  {dayEvents.map((e) => <li key={e.id}><button type="button" onClick={() => pick(e.id)} className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl bg-night-3 px-4 text-left"><span><b className="text-[15px]">{e.artist}</b> <span className="text-[13px] text-ink-2">{short(e.venue)} · {span(e)}</span></span><span className="text-[13px] font-bold text-navy">보기 →</span></button></li>)}
                </ul>
              )}

              <ul className="mt-3 divide-y divide-line border-t border-line">
                {list.filter((e) => ym(e.date) === m).map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => pick(e.id)} className={`flex min-h-[48px] w-full items-center gap-3 px-1 text-left ${e.id === current.id ? "font-black" : ""}`}>
                      <span className="num w-[150px] shrink-0 whitespace-nowrap text-[14px]">{Number(e.date.slice(5, 7))}/{Number(e.date.slice(8, 10))}({e.weekday}) {span(e)}</span>
                      <span className="min-w-0 flex-1 truncate text-[14px]">{e.artist}</span>
                      <span className="shrink-0 text-[12px] text-ink-3">{short(e.venue)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : <p className="mt-4 rounded-2xl bg-night-3 p-4 text-[14px] text-ink-2">이 조건에 맞는 공연이 없습니다.</p>}
        </div>
      )}
    </div>
  );
}
