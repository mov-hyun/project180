"use client";
import Weather from "./Weather";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Audience, DongStat, Ev, Forecast, RouteDong, Routes, Validation } from "@/lib/types";
import { dday, fmtMult, kClock, kDate, kHour, mult, fmtMin, ro, toMin } from "@/lib/calc";
import { useEvent, VENUE_POS } from "@/lib/event";
import { actions, useStore } from "@/lib/store";
import EventPicker from "./EventPicker";
import PosterStrip from "./PosterStrip";
import DemoSteps from "./DemoSteps";
import { LINE_COLOR, STEPS, DirFriend, dirOf, Hechi, Section, Tag, More, HeroCell, whenCells, AudienceBig, Spread, basisText } from "./ui";

const ForecastMap = dynamic(() => import("./ForecastMap"), { ssr: false, loading: () => <div className="h-72 animate-pulse rounded-[22px] bg-night-3 sm:h-96" /> });
type Mode = "pred" | "actual" | "naive";

/** 첫 화면 그림 */
function HeroArt() {
  return (
    <div className="relative h-44 sm:order-last sm:h-full sm:min-h-[320px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/img/hero.webp" alt="" className="absolute inset-0 h-full w-full object-cover object-[75%_55%] [mask-image:linear-gradient(to_top,transparent,rgba(0,0,0,.75)_50%,#000)] sm:[mask-image:linear-gradient(to_right,transparent,rgba(0,0,0,.65)_50%,#000)]" />
      {/* 해치는 그림 속 사람들 위에 얹지 않는다. 그림이 어두운 바탕으로 풀리는 자리에 세우고, 발밑에 가로등 불빛과 그림자를 깔아 같은 밤거리에 서 있게 한다 */}
      {([[84, "bottom-1.5 left-4 sm:hidden"], [132, "bottom-5 left-0 hidden sm:block"]] as [number, string][]).map(([h, pos]) => (
        <div key={h} className={`absolute z-10 ${pos}`}>
          <span className="absolute -bottom-2 left-1/2 h-6 w-[150%] -translate-x-1/2 rounded-[50%] bg-lamp/20 blur-lg" />
          <span className="absolute -bottom-0.5 left-1/2 h-2.5 w-[72%] -translate-x-1/2 rounded-[50%] bg-black/70 blur-[3px]" />
          <Hechi pose="wave" h={h} className="relative" />
        </div>
      ))}
    </div>
  );
}

/** 공연장에서 그 동네까지 가는 법 한 줄 */
const wayText = (d: RouteDong) => (d.mode === "walk" ? `걸어서 ${d.min}분` : `지하철 ${d.min}분 · ${d.board}역 ${(d.lines ?? []).map((l, i) => (i ? `${d.xfers?.[i - 1]} 환승 ${l}호선` : `${l}호선`)).join(" → ")} → ${d.station}역`) + (d.bus?.length ? ` · 버스 ${d.bus.join("·")}` : "");

export default function ForecastView({ events, forecasts, validation, audience, pilot, routes, demoShops = [], posters = {}, live = {} }: {
  /** 공연 당일 실시간 인구 기록에서 읽은, 관객이 빠져나가기 시작한 시각(분). 공연 id별 */ live?: Record<string, number | null>;
  /** 예매처가 공개한 포스터 주소(가수별) */ posters?: Record<string, { url: string; page: string; from: string }>;
  /** 첫 화면 예시용: 조건부 연장영업을 걸어 둔 공연장 근처 가상 상점 */ demoShops?: { dong:string; venue:string; id: string; name: string; closesAt: string; extendedUntil: string; eventId:string; home:string; arrive:number; after:number; min: number }[];
  routes: Routes; events: Ev[]; forecasts: Forecast[]; validation: Validation; audience: Audience[];
  pilot: { openCount: number; night: Record<string, DongStat> };
}) {
  const st=useStore();
  const { ev, now, setEvent } = useEvent(events);
  const [mode, setMode] = useState<Mode>("pred");
  const [moreAlong, setMoreAlong] = useState(false);
  const [busPick, setBusPick] = useState<string>();
  // 시간별 3D 보기: 켜면 지도가 기울고, 시간 칸(끝나기 전 1시간 ~ 끝난 뒤 4시간째)에 따라 동네가 오르내린다
  const [t3d, setT3d] = useState(false);
  const [tpos, setTpos] = useState(1);   // 시간 위치 0~4(다섯 시간대 사이는 직선으로 이어 보여 준다)
  const hourIx = Math.round(tpos);
  const [playing, setPlaying] = useState(false);
  const f = forecasts.find((x) => x.eventId === ev.id);
  const a = audience.find((x) => x.eventId === ev.id);
  // 공연 고르기에 붙일 규모(공연장 동네에서 나가는 이동 증가분)와 주 관객층
  const info = useMemo(() => Object.fromEntries(forecasts.map((x) => [x.eventId, { size: Math.max(0, x.outflow.find((o) => o.offset === 0)?.value ?? 0), aud: audience.find((q) => q.eventId === x.eventId)?.inferred }])), [forecasts, audience]);
  const sizes = useMemo(() => Object.fromEntries(Object.entries(info).map(([k, x]) => [k, Math.round(x.size)])), [info]);
  const v = validation.byPopulation.find((b) => b.population === "domestic")!;
  const hourly = f?.hourly;
  const lo = Math.min(3, Math.floor(tpos)), fr = tpos - lo;
  // 3D 기둥은 예보 시간(끝난 뒤 첫 한 시간)의 상위 10곳만 세우고, 시간이 바뀌어도 같은 열 곳이 오르내린다. 상위 5곳은 진한 색 + 이름표
  const i0 = Math.max(0, f?.outflow.findIndex((o) => o.offset === 0) ?? 0);
  const top10 = hourly ? Object.entries(hourly).sort((x, y) => (y[1][i0] ?? 0) - (x[1][i0] ?? 0)).slice(0, 10) : [];
  const towerTop = top10.slice(0, 5).map(([k]) => k);
  const tower = t3d && hourly ? Object.fromEntries(top10.map(([k, a]) => [k, Math.max(0, (a[lo] ?? 0) + ((a[lo + 1] ?? 0) - (a[lo] ?? 0)) * fr)] as [string, number])) : undefined;
  const towerMax = Math.max(1, ...top10.flatMap(([, a]) => a));
  useEffect(() => {
    if (!t3d || !playing) return;
    const id = setInterval(() => setTpos((x) => (x >= 4 ? 0 : Math.min(4, Math.round((x + 0.05) * 100) / 100))), 110);
    return () => clearInterval(id);
  }, [t3d, playing]);
  if (!f) return <p className="card p-5">이 공연의 예보를 불러오지 못했습니다.</p>;

  const isPast = ev.kind === "past";
  const m: Mode = isPast ? (mode === "pred" && f.predicted.length === 0 ? "actual" : mode) : "pred";
  const naiveRows = f.naive.top5.map((c, i) => ({ dong: c, name: f.naive.names[i], gu: "", level: "하", rank: i + 1, value: 0, usual: undefined as number | undefined, share: undefined as number | undefined }));
  const rows = m === "pred" ? f.predicted : m === "actual" ? f.actual ?? [] : naiveRows;
  // 지하철 경로는 예보(예상 이동)로 만든 것이라 예보 보기에서만 그린다
  const rt = m === "pred" ? routes.sets[routes.byEvent[ev.id]] : undefined;
  const buses = (rt?.bus ?? []).filter((b) => b.dongs.length > 0);
  const bus = buses.find((b) => b.no === busPick) ?? buses[0];
  const actualSet = new Set((f.actual ?? []).map((x) => x.dong));
  const top = f.predicted[0];
  const d = now ? dday(ev.date, now) : null;
  const when = `${kHour(f.window.startHour)}~${kHour(f.window.endHour).replace(/^(새벽|오전|낮|오후|저녁|밤) /, "")}`;
  const isKspo = ev.venue === "KSPO DOME";
  const fs = a?.measured?.foreignShareOfIncrease;
  const maxTotal = Math.max(...rows.map((p) => (p.usual ?? 0) + Math.max(p.value, 0)), 1);
  const topMult = top ? mult(top.usual, top.value) : null;
  const o0 = f.outflow.find((o) => o.offset === 0);
  const row2 = "mt-4 border-t border-white/12 pt-4";   // 대표 카드 둘째 줄 칸
  // 같은 공연의 앞선 회차(또는 오늘)가 실제로 몇 시간 만에 끝났는지 → 이번 회차에 옮겨 본다
  const liveOf = events.filter((e) => live[e.id] != null && e.title === ev.title && e.date <= ev.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  const liveDur = liveOf ? live[liveOf.id]! - toMin(liveOf.start) : null;
  const liveEnd = liveDur === null ? null : toMin(ev.start) + liveDur;
  const liveHour = liveEnd === null ? null : Math.ceil(liveEnd / 60);
  const liveSame = liveHour !== null && liveHour === f.window.startHour;
  const outMult = o0 ? mult(o0.usual, o0.value) : null;
  const n = (x: number) => Math.round(x).toLocaleString();
  // 시간대별 값은 다가오는 공연은 예보(지난 공연 평균), 2024년 공연은 실제 기록이라 그 보기에서만 켠다
  // 첫 화면 예시: 평소 마감으로는 식사(45분)가 안 되지만 연장하면 되는 가게
  const demo = demoShops.find(s=>s.eventId===ev.id);
  const registered = demo && st.regs.find(r=>r.shopId===demo.id && r.eventId===ev.id);
  const can3d = !!hourly && Object.keys(hourly).length > 0 && (isPast ? m === "actual" : true) && f.outflow.length === 5;

  return (
    <div>
      <p className="text-[20px] font-extrabold leading-[1.35] tracking-[-0.03em] text-ink sm:text-[25px]"><span className="neon text-navy">공연 사흘 전,</span><br />관객이 몰릴 골목과 시간을<br className="sm:hidden" /> 상인에게 예보합니다</p>

      <div className="opening">
        <div>
          <p className="font-bold text-sm text-lamp">{ev.artist} · {kDate(ev.date,ev.weekday)} · {ev.venue}</p>
          {demo && registered ? <>
            <h2 className="mt-2 text-[23px] sm:text-3xl font-extrabold">{demo.name} · {registered.closedAt?"영업 종료":registered.lockedAt?"영업 확정":"준비 등록"}</h2>
            <p className="mt-1 text-sm">평소 {demo.closesAt} 마감 · 이번 회차 {fmtMin(toMin(registered.extendedUntil))} 등록 · 이 기기에서 계속하기</p>
          </> : demo ? <>
            <h2 className="mt-2 text-[23px] sm:text-3xl font-extrabold leading-tight">{demo.min}명이 고르면, <br className="sm:hidden"/>마감이 {demo.closesAt} → {fmtMin(toMin(demo.extendedUntil))}</h2>
            <p className="mt-2 text-sm">{demo.name}에 {fmtMin(demo.arrive)} 도착 예상<br/>{demo.home}행 막차 전까지 <b className="text-lamp">{demo.after}분</b> 식사 가능</p>
          </> : <h2 className="mt-2 text-xl font-bold">어느 동네가 밤 영업을 준비하면 좋을까요?</h2>}
        </div>
        <div>
          <Link className="btn btn-primary w-full" href="/merchant" onClick={()=>demo && actions.set({eventId:ev.id,shopId:demo.id,dong:demo.dong,home:demo.home,via:undefined,guide:{eventId:ev.id,shopId:demo.id}})}>{registered?"우리 가게 운영 현황":demo ? "사장님으로 30초 시연 시작" : "사장님으로 준비하기"} →</Link>
          <Link className="subaction !text-white w-full justify-center" href="/audience">관객으로 막차 맞춰 가게 찾기 →</Link>
          <p className="text-center text-[12px] text-white/80">가상 상점 · 같은 브라우저에서 체험</p>
        </div>
      </div>
      <PosterStrip venueTabs posters={posters} events={events} current={ev} now={now} onPick={(id) => { setEvent(id); setMode("pred"); }} size={sizes} />

      <section className="rise mt-4 overflow-hidden rounded-[28px] bg-deep text-white sm:grid sm:grid-cols-[1.6fr_1fr]">
        <HeroArt />
        <div className="p-6 sm:p-9">
          <p className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-white">
            <span className="rounded-full bg-white/12 px-2.5 py-1">{isPast ? `${ev.date.slice(0, 4)}년 ${ev.type === "baseball" ? "경기" : "공연"} · 예보 채점` : d === null ? "골목 예보" : d === 0 ? "오늘 공연" : `${d}일 뒤 공연`}</span>
            {ev.artist} · {ev.venue}
          </p>
          {isPast ? (
            f.hits !== null ? (
              <h1 className="h1 mt-3">{kDate(ev.date, ev.weekday)} 공연,<br />예보한 5곳 중 <span className="lampmark">{f.hits}곳</span>이 맞았습니다</h1>
            ) : <h1 className="h1 mt-3">{kDate(ev.date, ev.weekday)} 공연,<br />앞선 사례가 없어 실제 이동만 봅니다</h1>
          ) : top ? (
            <h1 className="h1 mt-3">{kDate(ev.date, ev.weekday)} {kHour(f.window.startHour)},<br />관객은 <span className="lampmark">{top.name}</span>{ro(top.name)} 향합니다</h1>
          ) : <h1 className="h1 mt-3">이 공연은 아직 예보가 없습니다</h1>}
          {isPast
            ? <p className="mt-3 text-[14px] leading-6 text-white/80">{f.hits !== null ? `공연 전 자료만으로 만든 예보를 실제 이동과 비교했습니다. 평소 패턴대로 찍었다면 ${f.naive.hits}곳입니다.` : "이 공연장의 첫 사례라 예보를 만들 자료가 없었습니다."}</p>
            : (
              <div className="mt-5 grid grid-cols-2 gap-x-6 sm:gap-x-10">
                {whenCells(ev, f.window).map((c) => <HeroCell key={c.label} {...c} />)}
                {top && <HeroCell className={row2} accent label={`${top.name} 도착`} value={topMult ? `평소의 ${fmtMult(topMult)}` : `+${n(top.value)}건`} sub={topMult ? `${n(top.usual ?? 0)}건 → ${n((top.usual ?? 0) + top.value)}건` : "평소보다"} />}
                {liveOf && liveEnd !== null && liveDur !== null && (
                  <Link href="/report" className="order-last col-span-2 mt-4 flex items-start gap-2 rounded-2xl bg-white/8 px-4 py-3 text-[13px] leading-6 text-white/85">
                    <span className="mt-0.5 shrink-0 rounded-full bg-mint px-2 text-[11px] font-extrabold leading-5 text-white">실측</span>
                    <span>{liveOf.id === ev.id ? "오늘" : kDate(liveOf.date, liveOf.weekday)} 공연은 시작 <b className="num text-white">{Math.floor(liveDur / 60)}시간{liveDur % 60 ? ` ${liveDur % 60}분` : ""}</b> 뒤{liveOf.id === ev.id ? <>(<b className="num text-white">{kClock(liveEnd)}</b>)</> : ""}부터 빠져나갔습니다.{liveOf.id !== ev.id && <> 이번에도 같다면 <b className="num text-white">{kClock(liveEnd)}쯤</b>.</>}{liveSame && <> <b className="text-lamp">예보 시간대와 같습니다.</b></>} <span className="whitespace-nowrap text-white/60">공연장 일대 인구 →</span></span>
                  </Link>
                )}
                <Weather ev={ev} variant="hero" className={row2} fallback={o0 ? <HeroCell className={row2} label="공연장을 떠나는 이동" value={`+${n(o0.value)}건`} sub={outMult ? `평소의 ${fmtMult(outMult)}` : undefined} /> : null} />
              </div>
            )}
        </div>
      </section>

      <section className="mt-3 flex flex-wrap gap-x-5">
        <Link href="/merchant" className="subaction">우리 가게 연장 손익 계산 →</Link>
        <Link href="/audience" className="subaction">귀갓길 식당 보기 →</Link>
      </section>

      <div className="mt-4"><EventPicker events={events} current={ev} now={now} onPick={(id) => { setEvent(id); setMode("pred"); }} info={info} slim change="달력에서 고르기 · 지난 공연·경기 채점 보기" /></div>

      <Section title={m === "actual" ? "실제로 관객이 향한 동네" : m === "naive" ? "평소 이 시간에 많이 가는 동네" : "관객이 향할 동네 다섯 곳"} sub={`${when} · 끝난 뒤 첫 한 시간에 늘어나는 이동`}>
        {isPast && (
          <div className="mb-3 grid grid-cols-3 gap-2" role="tablist" aria-label="보기 전환">
            {([["pred", "예보"], ["actual", "실제"], ["naive", "평소 패턴"]] as [Mode, string][]).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={m === k} disabled={k === "pred" && f.predicted.length === 0} onClick={() => setMode(k)} className="chip disabled:opacity-40">{label}</button>
            ))}
          </div>
        )}
        {can3d && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <button type="button" aria-pressed={t3d} onClick={() => { setT3d((x) => !x); setPlaying(!t3d); setTpos(t3d ? 1 : 0); }} className="chip min-h-[40px] px-3.5 text-[13px]">{t3d?"평면 지도로 돌아가기":"시간별로 보기 · 3D"}</button>
            {t3d && (
              <>
                <button type="button" aria-label={playing ? "멈춤" : "재생"} onClick={() => setPlaying((x) => !x)} className="flex h-10 w-10 items-center justify-center rounded-full bg-night-3 text-[13px] font-extrabold">{playing ? "❚❚" : "▶"}</button>
                <div className="min-w-[240px] flex-1">
                  <input type="range" min={0} max={4} step={0.05} value={tpos} aria-label="시간" aria-valuetext={`${kHour((f.window.startHour + f.outflow[hourIx].offset + 24) % 24)}부터`}
                    onChange={(e) => { setTpos(Number(e.target.value)); setPlaying(false); }} className="time-slider block w-full" />
                  <div className="num mt-0.5 flex justify-between text-[11px] font-semibold text-ink-3">
                    {f.outflow.map((o, i) => <button key={o.offset} type="button" onClick={() => { setTpos(i); setPlaying(false); }} className={`min-h-[24px] ${hourIx === i ? "font-extrabold text-navy" : ""}`}>{kHour((f.window.startHour + o.offset + 24) % 24)}{o.offset === 0 ? " 예보" : ""}</button>)}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
        {can3d && t3d && <p className="num mb-2 text-[13px] text-ink-2"><b className="text-ink">{kHour((f.window.startHour + f.outflow[hourIx].offset + 24) % 24)}부터 한 시간</b> · 공연장을 떠나는 이동 {f.outflow[hourIx].value >= 0 ? "+" : ""}{n(f.outflow[hourIx].value)}건 · 높이 = 그 동네 도착 증가분 · <b className="text-navy">진한 파랑</b> 예보 상위 5곳, 옅은 색 6~10위(올리면 이름) · <span className="hidden sm:inline">끌어서 회전 · Shift와 함께 끌어 이동</span><span className="sm:hidden">두 손가락으로 회전</span>{f.outflow[hourIx].offset === 0 ? "" : f.outflow[hourIx].offset < 0 ? " (공연 중)" : " (참고)"}</p>}
        <div className="card overflow-hidden lg:grid lg:grid-cols-[1.3fr_1fr]">
          <ForecastMap tower={can3d ? tower : undefined} towerTop={towerTop} towerMax={towerMax} towerKey={`${ev.id}:${m}:${tpos}`} towerInstant={t3d} rail={rt ? { key: `${routes.byEvent[ev.id]}`, stations: routes.stations, segs: rt.segs, stops: rt.stops, bus: (routes.bus[ev.venue] ?? []).filter((b) => buses.some((x) => x.no === b.no)), busSel: bus?.no, labels: [...new Set([...rt.branches.slice(0, 3).flatMap((b) => [b.board, b.toward[0]]), ...rows.flatMap((p) => (rt.dongs[p.dong]?.station ? [rt.dongs[p.dong].station!] : []))])].slice(0, 9) } : undefined}
            areas={rows.map((p) => { const way = rt?.dongs[p.dong]; return { dong: p.dong, name: p.name, level: p.level, rank: p.rank, via: way?.mode, weight: m === "naive" ? undefined : Math.max(p.value, 0) }; })} venue={{ ...VENUE_POS[ev.venue], name: ev.venue }} className="h-72 rounded-none sm:h-96 lg:h-full lg:min-h-[420px]" />
          <ol className="divide-y divide-line px-5">
            {rows.map((p) => {
              const mm = m === "naive" ? null : mult(p.usual, p.value);
              const usual = p.usual ?? 0, total = usual + Math.max(p.value, 0);
              return (
                <li key={p.dong} className="py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="num flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy text-[14px] font-extrabold text-white">{p.rank}</span>
                    <span className="flex-1 text-[16px] font-extrabold leading-6">{p.name}{p.gu && <span className="ml-1.5 text-[13px] font-semibold text-ink-3">{p.gu}</span>}</span>
                    {isPast && m === "pred" ? <Tag tone={actualSet.has(p.dong) ? "ok" : "demo"}>{actualSet.has(p.dong) ? "맞음" : "빗나감"}</Tag> : m !== "naive" && <span className="num text-[17px] font-extrabold leading-6">+{n(p.value)}<span className="text-[13px]">건</span></span>}
                  </div>
                  {m !== "naive" && (
                    <div className="ml-11 mt-2">
                      <div className="flex h-3.5 overflow-hidden rounded-full bg-night-3" role="img" aria-label={`평소 ${n(usual)}건에서 ${n(total)}건으로`}>
                        <div className="h-full bg-[#c4cad3]" style={{ width: `${(usual / maxTotal) * 100}%` }} />
                        <div className="h-full bg-amber" style={{ width: `${(Math.max(p.value, 0) / maxTotal) * 100}%` }} />
                      </div>
                      <p className="num mt-1 text-[13px] text-ink-2">평소 {n(usual)}건 → <b className="text-ink">{n(total)}건</b>{mm ? <b className="text-navy"> · {fmtMult(mm)}</b> : null}</p>
                      {rt?.dongs[p.dong] && <p className="mt-0.5 text-[13px] text-ink-2">공연장에서 <b className="text-ink">{wayText(rt.dongs[p.dong])}</b></p>}
                    </div>
                  )}
                </li>
              );
            })}
            {rows.length === 0 && <li className="py-6 text-ink-3">보여 줄 동네가 없습니다.</li>}
          </ol>
        </div>
        {m !== "naive" && (
          <div className="mt-3 grid gap-2 rounded-2xl bg-night-3 p-4 text-[13px] text-ink-2 sm:grid-cols-2">
            <p className="map-key flex flex-wrap items-center gap-x-3 gap-y-1"><b className="text-ink">지도</b><span className="flex items-center gap-1.5"><i className="num inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-ink text-[10px] font-bold not-italic text-white">1</i>번호를 누르면 이름·건수</span><span className="flex items-center gap-1.5"><svg width="28" height="10" aria-hidden><line x1="0" y1="5" x2="19" y2="5" stroke="#e03131" strokeWidth="2.5" strokeDasharray="5 3" /><path d="M18 0.5l9 4.5-9 4.5z" fill="#e03131" /></svg>{rt ? "걸어서 가는 방향" : "관객이 향하는 방향"}</span>{rt && <span className="flex items-center gap-1.5"><svg width="30" height="10" aria-hidden><line x1="1" y1="5" x2="29" y2="5" stroke={LINE_COLOR[rt.branches[0]?.line ?? 5]} strokeWidth="6" strokeLinecap="round" /></svg>지하철(굵을수록 많이 지나감)</span>}{buses.length > 0 && <span className="flex items-center gap-1.5"><svg width="26" height="10" aria-hidden><line x1="1" y1="5" x2="25" y2="5" stroke="#2f9e6b" strokeWidth="2" strokeDasharray="3 4" strokeLinecap="round" /></svg>공연장 앞에서 타는 시내버스</span>}{STEPS.map(([, c, l]) => <span key={l} className="flex items-center gap-1.5"><i className="inline-block h-3 w-4 rounded-[3px]" style={{ background: c }} />{l}</span>)}</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><b className="text-ink">막대</b><span className="flex items-center gap-1.5"><i className="inline-block h-3 w-5 rounded-full bg-[#c4cad3]" />평소(공연 없는 날)</span><span className="flex items-center gap-1.5"><i className="inline-block h-3 w-5 rounded-full bg-amber" />공연일에 늘어나는 만큼</span></p>
          </div>
        )}
        {bus && (
          <details className="more mt-1"><summary>공연장 앞에서 타는 버스 노선별로 보기</summary>
          <div className="mt-1 rounded-2xl bg-night-3 p-4">
            <p className="text-[13px] font-bold text-ink">공연장 앞에서 타는 버스 <span className="font-medium text-ink-3">· {bus.stop} 정류장(공연장에서 걸어서 {bus.walkMin}분)</span></p>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="버스 노선">
              {buses.map((b) => <button key={b.no} type="button" aria-pressed={b.no === bus.no} onClick={() => setBusPick(b.no)} className="num min-h-[40px] rounded-full bg-night-2 px-3.5 text-[14px] font-extrabold text-ink aria-pressed:bg-[#2f9e6b] aria-pressed:text-white">{b.no}</button>)}
            </div>
            <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {bus.dongs.map((d) => (
                <li key={d.dong} className="flex items-center justify-between gap-2 rounded-xl bg-night-2 px-3.5 py-2.5 text-[14px]">
                  <span><b>{d.name}</b><span className="num ml-1.5 text-[13px] text-ink-2">{d.stops}정거장</span></span>
                  <span className="num text-[13px] font-bold text-navy">예상 이동 +{n(d.value)}건</span>
                </li>
              ))}
            </ul>
            <More label="이 숫자는 무엇인가요">{bus.no}번이 15정거장 안에 서는 동네 가운데 예상 이동이 큰 곳입니다. 건수는 그 동네로 가는 전체 예상 이동이고, 이 버스를 탄 사람 수가 아닙니다.</More>
          </div>
          </details>
        )}
        <More label="숫자 읽는 법">{ev.venue}이 있는 동네에서 출발해 그 동네에 도착한 내국인 이동 건수입니다(서울시·KT 통신 데이터). {isPast ? "평소는 공연 없는 같은 요일 비교일의 중앙값입니다." : `${basisText(f, ev.artist, ev.venue)}의 기록으로 예보합니다.`} 이동 건수는 가게 손님 수와 다릅니다.</More>
      </Section>

      {rt && (
        <Section icon="station" title="관객이 지나가는 길목" sub="지하철 방향별 예상 이동과 지나가는 동네">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {rt.branches.filter((b) => b.flow >= 20).slice(0, 3).map((b) => { const to = routes.stations[b.toward[0]] ?? routes.stations[b.first]; const dir = to ? dirOf(VENUE_POS[ev.venue], { lat: to[0], lng: to[1] }) : null; return (
              <div key={b.first} className="card relative p-4">
                {dir && <span className="absolute right-3 top-3 flex flex-col items-center"><DirFriend dir={dir} h={46} /><span className="mt-0.5 text-[11px] font-bold text-ink-3">{dir}쪽</span></span>}
                <p className="flex items-center gap-2 pr-12 text-[13px] font-bold text-ink-2"><span className="rounded-full px-2 py-0.5 text-[12px] font-extrabold text-white" style={{ background: LINE_COLOR[b.line] }}>{b.line}호선</span>{b.toward.join("·")} 방향</p>
                <p className="num mt-1.5 text-[24px] font-extrabold leading-8">+{n(b.flow)}<span className="text-[14px] font-bold">건</span></p>
                <p className="text-[12px] text-ink-3">{b.board}역 탑승 · 공연장에서 걸어서 {b.boardWalk}분</p>
              </div>
            ); })}
            {rt.total.walk > 0 && (
              <div className="card p-4">
                <p className="flex items-center gap-2 text-[13px] font-bold text-ink-2"><span className="rounded-full bg-warn px-2 py-0.5 text-[12px] font-extrabold text-white">걸어서</span>가까운 동네</p>
                <p className="num mt-1.5 text-[24px] font-extrabold leading-8">+{n(rt.total.walk)}<span className="text-[14px] font-bold">건</span></p>
                <p className="text-[12px] text-ink-3">공연장에서 걸어서 25분 안</p>
              </div>
            )}
          </div>
          <div className="card mt-3 px-5 py-2">
            <ol className="sm:grid sm:grid-cols-2 sm:gap-x-8">
              {(moreAlong ? rt.along : rt.along.slice(0, 6)).map((x) => (
                <li key={x.dong} className="grid grid-cols-[1fr_auto] items-center gap-x-3 border-b border-line py-3">
                  <p className="text-[15px] font-extrabold leading-6">{x.name}<span className="ml-1.5 text-[13px] font-semibold text-ink-3">{x.gu} · {x.stations.slice(0, 2).map((s) => `${s}역`).join("·")}</span></p>
                  <p className="num text-right text-[15px] font-extrabold">+{n(x.pass)}건<span className="ml-1 text-[12px] font-semibold text-ink-3">지나감</span></p>
                  <div className="col-span-2 mt-1.5 flex items-center gap-2">
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-night-3"><div className="h-full rounded-full bg-amber" style={{ width: `${(x.pass / Math.max(rt.along[0]?.pass ?? 1, 1)) * 100}%` }} /></div>
                    <span className="num w-[92px] shrink-0 text-right text-[12px] text-ink-3">{x.alight > 0 ? `이 동네 도착 +${n(x.alight)}건` : ""}</span>
                  </div>
                </li>
              ))}
            </ol>
            {rt.along.length > 6 && <button type="button" className="min-h-[44px] w-full text-[14px] font-bold text-navy" onClick={() => setMoreAlong((x) => !x)}>{moreAlong ? "접기" : `길목 동네 ${rt.along.length - 6}곳 더 보기`}</button>}
          </div>
          <More label="길목 숫자 읽는 법">이 동네의 역을 지나가는 예상 이동입니다. 길목에 있는 가게는 이 숫자를 보고 &ldquo;가는 길에 들르는&rdquo; 관객을 위한 홍보와 티켓 혜택을 준비할 수 있습니다. 생활이동 자료에는 탄 수단이 없어, 건수는 수단을 가리지 않은 값이고 경로는 지하철 1~9호선의 가장 빠른 길로 그렸습니다{rt.total.other > 0 ? `(역이 먼 동네 +${n(rt.total.other)}건은 제외)` : ""}.</More>
        </Section>
      )}


      <Section icon="target" title="얼마나 맞나요?" sub={`지난 공연·경기 ${validation.evaluatedDays}일, 끝난 뒤 이동이 몰린 한 시간에 향한 동네를 그 행사 전 자료만으로 예보해 채점했습니다`}>
        <div className="card p-5">
          {([["프로젝트180 예보", v.meanHits60, "#2468f2"], ["평소 패턴대로 찍기", v.meanHitsNaive, "#c4cad3"]] as [string, number, string][]).map(([label, val, color]) => (
            <div key={label} className="mb-4 last:mb-0">
              <p className="flex items-baseline justify-between"><span className="text-[15px] font-bold">{label}</span><span className="num text-[14px] text-ink-2">5곳 중 <b className="text-[22px] font-extrabold text-ink">{val.toFixed(1)}</b>곳</span></p>
              <div className="mt-1.5 h-4 overflow-hidden rounded-full bg-night-3"><div className="h-full rounded-full" style={{ width: `${(val / 5) * 100}%`, background: color }} /></div>
            </div>
          ))}
          {validation.segments && validation.segments.length > 1 && (
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {validation.segments.map((x) => <div key={x.key} className="rounded-2xl bg-night-3 p-3"><p className="text-[12px] font-semibold text-ink-3">{x.label} {x.days}일</p><p className="num mt-0.5 text-[14px] font-bold">예보 <b className="text-[18px] font-extrabold text-navy">{x.meanHits60.toFixed(1)}</b> · 평소 {x.meanHitsNaive.toFixed(1)}</p></div>)}
            </div>
          )}
          <p className="mt-4 text-[14px] leading-6 text-ink-2">{validation.evaluatedDays}일 가운데 <b className="text-ink">{v.winTieLoss[0]}일은 예보가 앞섰고 {v.winTieLoss[1]}일은 같았습니다</b>(뒤진 날 {v.winTieLoss[2]}일).  <Link href="/data" className="font-bold underline">날짜별 결과와 한계</Link></p>
          {validation.strict && validation.peakShift && <More label="채점 기준">공지된 종료 시각과 관객이 실제로 나오는 시각은 자주 어긋납니다. 지난 행사 가운데 공지 기준 그 시간에 몰린 날이 {validation.peakShift.same}일, 한 시간 이른 날이 {validation.peakShift.earlier}일, 늦은 날이 {validation.peakShift.later}일이었습니다. 그래서 공지 기준 앞뒤 한 시간 안에서 이동이 가장 몰린 한 시간으로 채점했습니다. 공지된 시각 그대로 채점하면 5곳 중 {validation.strict.meanHits60.toFixed(1)}곳(평소 패턴 {validation.strict.meanHitsNaive.toFixed(1)}곳)입니다.</More>}
        </div>
      </Section>

      <Section icon="audience" title="누가 오나요?" right={<Tag tone="demo">AI 추정</Tag>}>
        <div className="card p-5">
          {a ? (
            <>
              <AudienceBig aud={a.inferred} />
              <p className="mt-3 flex flex-wrap gap-1.5"><Tag>{a.inferred.companion}</Tag>{a.inferred.tasteKeywords.slice(0, 4).map((k) => <Tag key={k}>{k}</Tag>)}</p>
              {a.measured && fs != null && (
                <p className="mt-3 rounded-2xl bg-night-3 p-4 text-[14px] leading-6"><Tag tone="ok">실제 기록</Tag> 이날 공연 직후 늘어난 이동 가운데 <b>외국인이 {Math.round(fs * 100)}%</b>였습니다(단기 체류 외국인 {Math.round(a.measured.shortTermForeign.event).toLocaleString()}건, 평소 {Math.round(a.measured.shortTermForeign.control).toLocaleString()}건).{a.check && <> AI 추정과 {a.check.foreignLevelMatched ? "일치합니다" : "달랐습니다"}.</>}</p>
              )}
            </>
          ) : <p className="text-ink-3">관객 추정이 없습니다.</p>}
        </div>
      </Section>

      <Section icon="curtain" title="언제 몰리나요?" sub={isPast ? "이 공연의 실제 기록" : "지난 공연들의 평균"}>
        <div className="card p-5">
          {o0 && o0.usual !== undefined && (
            <p className="text-[16px] font-extrabold leading-7">예보 구간 한 시간, 공연장 동네를 떠나는 이동이<br /><span className="num">평소 {n(o0.usual)}건 → <span className="hl">{n(o0.usual + o0.value)}건</span></span>{outMult && <span className="num"> ({fmtMult(outMult)})</span>}</p>
          )}
          <div className="mt-5 flex h-48 items-end gap-3">
            {(() => { const mx = Math.max(...f.outflow.map((o) => Math.max(o.usual ?? 0, (o.usual ?? 0) + o.value)), 1); return f.outflow.map((o) => {
              const hour = (f.window.startHour + o.offset + 24) % 24;
              const u = o.usual ?? 0, e = Math.max(0, u + o.value);
              // 다음 날 자료가 없는 시간대는 0처럼 그리지 않는다
              if (f.missingOffsets?.includes(o.offset)) return (
                <div key={o.offset} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="text-[11px] font-semibold text-ink-3">자료 없음</span>
                  <div className="w-full flex-1" />
                  <span className="whitespace-nowrap text-[12px] font-semibold text-ink-3">{kHour(hour)}</span>
                </div>
              );
              return (
                <div key={o.offset} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className={`num text-[12px] ${o.offset === 0 ? "font-extrabold text-navy" : "font-semibold text-ink-3"}`}>{n(e)}</span>
                  <div className="flex w-full flex-1 items-end justify-center gap-1">
                    <div className="w-1/2 max-w-7 rounded-t-md bg-[#c4cad3]" style={{ height: `${Math.max(2, (u / mx) * 100)}%` }} />
                    <div className="w-1/2 max-w-7 rounded-t-md" style={{ height: `${Math.max(2, (e / mx) * 100)}%`, background: o.offset === 0 ? "#2468f2" : "#8db4fa" }} />
                  </div>
                  <span className={`whitespace-nowrap text-[12px] ${o.offset === 0 ? "rounded-full bg-navy px-2 py-0.5 font-bold text-white" : "font-semibold text-ink-3"}`}>{o.offset === 0 ? "예보 구간" : kHour(hour)}</span>
                </div>
              );
            }); })()}
          </div>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2"><span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm bg-[#c4cad3]" />평소</span><span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm bg-mid" />공연일</span><span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm bg-amber" />공연일 · 예보 구간</span></p>
          {!isPast && f.spread && f.spread.days.length > 1 && o0 && (
            <div className="mt-4 rounded-2xl bg-night-3 p-4">
              <p className="text-[13px] font-bold">지난 공연 {f.spread.days.length}일에는 공연장을 떠나는 이동이 실제로 몇 건 늘었나{f.band && <span className="num ml-1.5 rounded-full bg-tint px-2 py-0.5 text-[12px] font-extrabold text-navy">절반은 {f.band.out[0] > 0 ? "+" : ""}{n(f.band.out[0])}~+{n(f.band.out[1])}건</span>}</p>
              <Spread values={f.spread.days.map((d) => d.out)} days={f.spread.days} mean={o0.value} band={f.band?.out} />
              <More label="어느 공연 기록인가요">공연이 끝난 뒤 첫 한 시간 기준입니다. {basisText(f, ev.artist, ev.venue)}. 점에 마우스를 올리면 날짜와 가수가 보입니다.</More>
            </div>
          )}
          <More label="왜 첫 한 시간만 예보하나요">공연이 끝나면 두 시간쯤 이동이 몰립니다. 그중 어디로 가는지는 <b className="text-ink">첫 한 시간</b>이 잘 맞습니다(5곳 중 {v.meanHits60.toFixed(1)}곳, 그 뒤 두 시간은 {v.meanHits60to180.toFixed(1)}곳). 그래서 첫 한 시간만 예보합니다.</More>
        </div>
      </Section>

      {isKspo && (
        <Section title="왜 방이동 골목인가요?">
          <div className="grid grid-cols-3 gap-3">
            {([[pilot.openCount.toLocaleString(), "곳", "방이1·2동에서 영업 중인 음식점"], [String(Math.round((pilot.night["11710562"]?.foodNightShare ?? 0) * 100)), "%", "방이2동 음식점 매출 중 밤 9~12시"], [((pilot.night["11710566"]?.foodNightShare ?? 0) * 100).toFixed(1), "%", "공연장이 있는 오륜동의 밤 매출"]] as [string, string, string][]).map(([n, u, t], i) => (
              <div key={t} className="card p-4"><p className={`num text-[23px] font-extrabold leading-8 ${i === 2 ? "text-ink-3" : "text-navy"}`}>{n}<span className="text-[14px]">{u}</span></p><p className="mt-1 text-[12px] leading-5 text-ink-2">{t}</p></div>
            ))}
          </div>
          <p className="mt-3 text-[14px] leading-7 text-ink-2">공연장 바로 옆 동네는 밤 장사가 거의 없습니다. 관객이 지나가는 방이동 골목은 밤 장사를 하지만, <b className="text-ink">공연이 언제 끝나고 사람이 얼마나 올지</b> 미리 알 방법이 없었습니다.</p>
        </Section>
      )}
      <DemoSteps at={1} />
    </div>
  );
}
