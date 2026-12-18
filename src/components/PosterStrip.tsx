"use client";
import { useEffect, useRef, useState } from "react";
import type { Ev } from "@/lib/types";
import { dday } from "@/lib/calc";

/** 장르별 포스터 색(공식 포스터가 아니라 이 서비스가 그린 카드) */
const TONE: Record<string, [string, string]> = { 밴드: ["#16245f", "#3b6cf6"], 아이돌: ["#4a1570", "#ef5ba1"], 발라드: ["#0a433f", "#1bb3a1"], 힙합: ["#14181f", "#5b6675"], "팝·발라드": ["#2c1a66", "#6ea8ff"], 팝: ["#6d1040", "#d6337a"] };
const FALLBACK: [string, string][] = [["#16245f", "#3b6cf6"], ["#4a1570", "#ef5ba1"], ["#0a433f", "#1bb3a1"], ["#2c1a66", "#6ea8ff"]];
/** 자료가 쌓이면 같은 방식으로 넓힐 공연장(아직 예보 없음) */
const SOON = ["서울아레나", "잠실종합운동장"];
const md = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;
const ymd = (d: string) => `${d.slice(2, 4)}.${md(d)}`;
/** 프로야구 경기의 상대 팀(경기 기록 제목에서) */
const opp = (e: Ev) => e.title.match(/상대\s*([^\s|]+)/)?.[1] ?? "상대 팀";
const home = (e: Ev) => e.artist.split(" ")[0];
const keyOf = (e: Ev) => (e.type === "baseball" ? `야구|${opp(e)}` : `${e.artist}|${e.venue}`);

/** 예보 화면 맨 위의 공연 고르기: 다가오는 공연을 가수별 포스터 카드로 늘어놓고, 고른 공연의 회차를 바로 아래에서 고른다 */
export default function PosterStrip({ events, current, now, onPick, size, posters = {}, hint, className = "mt-4", venueTabs = false, games = [] }: { /** 프로야구 지난 경기(상대 팀별 카드로 같은 줄에 놓는다) */ games?: Ev[]; /** 공연장 고르기 줄을 보인다(예보 화면) */ venueTabs?: boolean; /** 제목 옆 안내 */ hint?: string; className?: string; posters?: Record<string, { url: string; page: string; from: string }>; events: Ev[]; current: Ev; now: Date | null; onPick: (id: string) => void; size?: Record<string, number> }) {
  const [venue, setVenue] = useState<string | null>(null);
  const upAll = events.filter((e) => e.kind === "upcoming" && (!now || dday(e.date, now) >= 0));
  const venues = [...new Set(upAll.map((e) => e.venue))];
  const up = venue ? upAll.filter((e) => e.venue === venue) : upAll;
  const groups: { key: string; evs: Ev[] }[] = [];
  for (const e of [...up, ...(venue && venue !== games[0]?.venue ? [] : games)]) { const key = keyOf(e); const g = groups.find((x) => x.key === key); if (g) g.evs.push(e); else groups.push({ key, evs: [e] }); }
  const curKey = keyOf(current);
  const what = games.length ? "공연·경기" : "공연";
  const cur = groups.find((g) => g.key === curKey);
  // 고른 공연의 카드가 가려져 있으면 그 카드까지 옆으로 옮긴다(세로 위치는 건드리지 않는다)
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = box.current, el = b?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!b || !el) return;
    const l = el.offsetLeft - b.offsetLeft;
    if (l < b.scrollLeft || l + el.offsetWidth > b.scrollLeft + b.clientWidth) b.scrollTo({ left: Math.max(0, l - 16), behavior: "smooth" });
  }, [curKey]);
  if (groups.length === 0) return null;
  return (
    <section className={className} aria-label={`${what} 고르기`}>
      <p className="flex flex-wrap items-baseline gap-x-2"><b className="shrink-0 whitespace-nowrap text-[17px] font-bold tracking-tight">{what} 고르기</b><span className="text-[12px] font-semibold text-ink-3">{hint ?? `공연 ${up.length}회${games.length?" · 지난 경기 "+games.length+"회":""} · 옆으로 넘기세요`}</span></p>
      {venueTabs && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="공연장">
          <button type="button" aria-pressed={venue === null} onClick={() => setVenue(null)} className="chip min-h-[36px] px-3 text-[13px]">전체</button>
          {venues.map((v) => <button key={v} type="button" aria-pressed={venue === v} onClick={() => setVenue(v)} className="chip min-h-[36px] px-3 text-[13px]">{v} <span className="num ml-1 opacity-60">{upAll.filter((e) => e.venue === v).length}회</span></button>)}
          {SOON.map((v) => <span key={v} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-dashed border-line px-3 text-[13px] font-semibold text-ink-3">{v}<span className="text-[11px] font-bold">확장 예정</span></span>)}
        </div>
      )}
      <div ref={box} className="-mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-2 pt-2 sm:-mx-2 sm:scroll-px-2 sm:px-2">
        {groups.map((g, i) => {
          const e = g.evs[0], on = g.key === curKey;
          const game = e.type === "baseball";
          const kind = e.style ?? e.genre ?? "공연";
          const [a, b] = game ? ["#4b0f1c", "#a3243b"] : TONE[kind] ?? FALLBACK[i % FALLBACK.length];
          const n = Math.round(on && size?.[current.id] !== undefined ? size[current.id] : Math.max(...g.evs.map((x) => size?.[x.id] ?? 0)));
          return (
            <button key={g.key} type="button" aria-pressed={on} onClick={() => onPick((on ? current : e).id)}
              className={`relative flex aspect-[3/4] w-[128px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl p-3 text-left text-white transition sm:w-[148px] ${on ? "ring-4 ring-navy ring-offset-2 ring-offset-night" : "opacity-80 hover:opacity-100"}`}
              style={{ background: `linear-gradient(155deg, ${a} 10%, ${b} 100%)` }}>
              {game ? (
                <span className="pointer-events-none absolute inset-x-0 top-[26%] text-center" aria-hidden>
                  <b className="block text-[24px] font-extrabold leading-none tracking-tight">{home(e)}</b>
                  <span className="my-1 block text-[11px] font-bold tracking-[0.2em] text-white/70">VS</span>
                  <b className="block text-[24px] font-extrabold leading-none tracking-tight">{opp(e)}</b>
                </span>
              ) : posters[e.artist] ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={posters[e.artist].url} alt={`${e.artist} 공연 포스터`} loading="lazy" referrerPolicy="no-referrer" onError={(x) => { x.currentTarget.style.display = "none"; }} className="absolute inset-0 h-full w-full object-cover" />
                  <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/35" aria-hidden />
                </>
              ) : (
                <>
                  <span className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/15" aria-hidden />
                  <span className="pointer-events-none absolute -bottom-10 -left-8 h-28 w-28 rounded-full bg-black/15" aria-hidden />
                </>
              )}
              <span className="relative flex items-center justify-between text-[11px] font-bold"><span className="rounded-full bg-white/20 px-2 py-0.5">{kind}</span>{on && <span className="rounded-full bg-lamp px-2 py-0.5 text-deep">보는 중</span>}</span>
              <span className="relative">
                {game ? <span className="sr-only">{home(e)} 대 {opp(e)}</span> : <b className="block break-keep text-[21px] font-extrabold leading-[1.1] tracking-tight">{e.artist}</b>}
                <span className="num mt-1.5 block text-[12px] font-bold">{game ? `지난 경기 ${g.evs.length}번` : `${md(e.date)}${g.evs.length > 1 ? `–${md(g.evs[g.evs.length - 1].date)}` : ""} · ${g.evs.length}회`}</span>
                <span className="block truncate text-[11px] font-semibold text-white/75">{e.venue}{n > 0 ? ` · +${n.toLocaleString("ko-KR")}건` : ""}</span>
              </span>
            </button>
          );
        })}
      </div>
      {Object.keys(posters).length > 0 && <p className="text-[11px] leading-4 text-ink-3">포스터: 각 공연 예매처(멜론티켓·NOL 티켓·티켓링크) 공개 이미지 · 저작권은 기획사·예매처{posters[current.artist] && <> · <a className="underline" href={posters[current.artist].page} target="_blank" rel="noreferrer">{current.artist} 예매처 보기</a></>}</p>}
      {cur && (cur.evs.length > 1 || current.type === "baseball") && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={current.type === "baseball" ? "경기" : "회차"}>
          {cur.evs.map((e) => <button key={e.id} type="button" aria-pressed={e.id === current.id} onClick={() => onPick(e.id)} className="chip num min-h-[40px] px-3 text-[13px]">{e.type === "baseball" ? ymd(e.date) : md(e.date)} <span data-no-tr>{e.weekday}</span> {e.start}</button>)}
          {current.type === "baseball" && <span className="text-[12px] font-semibold text-ink-3">다음 시즌 일정 발표 전이라 지난 경기 기록으로 봅니다</span>}
        </div>
      )}
    </section>
  );
}
