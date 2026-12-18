"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import type { Audience, DongStat, Ev, Forecast, RouteDong, Routes, Validation } from "@/lib/types";
import { dday, endMin, fmtMult, kClock, kDate, kHour, mult, ro } from "@/lib/calc";
import { useEvent, VENUE_POS } from "@/lib/event";
import EventPicker from "./EventPicker";
import DemoSteps from "./DemoSteps";
import { LINE_COLOR, STEPS, Hechi, Icon, Section, Tag } from "./ui";

const ForecastMap = dynamic(() => import("./ForecastMap"), { ssr: false, loading: () => <div className="h-72 animate-pulse rounded-[22px] bg-night-3 sm:h-96" /> });
type Mode = "pred" | "actual" | "naive";

/** 첫 화면 그림 */
function HeroArt() {
  return (
    <div className="relative h-44 sm:order-last sm:h-full sm:min-h-[320px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/img/hero.webp" alt="" className="absolute inset-0 h-full w-full object-cover object-[75%_55%]" />
      <div className="absolute inset-0 bg-gradient-to-t from-deep via-deep/10 to-transparent sm:bg-gradient-to-r" />
      <Hechi pose="wave" h={84} className="absolute bottom-1 right-2 z-10 sm:hidden" />
      <Hechi pose="wave" h={128} className="absolute bottom-3 right-4 z-10 hidden sm:block" />
    </div>
  );
}

/** 공연장에서 그 동네까지 가는 법 한 줄 */
const wayText = (d: RouteDong) => (d.mode === "walk" ? `걸어서 ${d.min}분` : `지하철 ${d.min}분 · ${d.board}역 ${(d.lines ?? []).map((l, i) => (i ? `${d.xfers?.[i - 1]} 환승 ${l}호선` : `${l}호선`)).join(" → ")} → ${d.station}역`) + (d.bus?.length ? ` · 버스 ${d.bus.join("·")}` : "");

export default function ForecastView({ events, forecasts, validation, audience, pilot, routes }: {
  routes: Routes; events: Ev[]; forecasts: Forecast[]; validation: Validation; audience: Audience[];
  pilot: { openCount: number; night: Record<string, DongStat> };
}) {
  const { ev, now, setEvent } = useEvent(events);
  const [mode, setMode] = useState<Mode>("pred");
  const [moreAlong, setMoreAlong] = useState(false);
  const [busPick, setBusPick] = useState<string>();
  const f = forecasts.find((x) => x.eventId === ev.id);
  const a = audience.find((x) => x.eventId === ev.id);
  const v = validation.byPopulation.find((b) => b.population === "domestic")!;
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
  const outMult = o0 ? mult(o0.usual, o0.value) : null;
  const n = (x: number) => Math.round(x).toLocaleString();

  return (
    <div>
      <p className="text-[20px] font-extrabold leading-[1.35] tracking-[-0.03em] text-ink sm:text-[25px]"><span className="text-navy">공연 사흘 전,</span><br />관객이 몰릴 골목과 시간을<br className="sm:hidden" /> 상인에게 예보합니다</p>

      <section className="rise mt-5 overflow-hidden rounded-[28px] bg-deep text-white sm:grid sm:grid-cols-[1.15fr_1fr]">
        <HeroArt />
        <div className="p-6 sm:p-9">
          <p className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-white">
            <span className="rounded-full bg-white/12 px-2.5 py-1">{isPast ? "2024년 공연 · 예보 채점" : d === null ? "골목 예보" : d === 0 ? "오늘 공연" : `${d}일 뒤 공연`}</span>
            {ev.artist} · {ev.venue}
          </p>
          {isPast ? (
            f.hits !== null ? (
              <h1 className="h1 mt-3">{kDate(ev.date, ev.weekday)} 공연,<br />예보한 5곳 중 <span className="lampmark">{f.hits}곳</span>이 맞았습니다</h1>
            ) : <h1 className="h1 mt-3">{kDate(ev.date, ev.weekday)} 공연,<br />앞선 사례가 없어 실제 이동만 봅니다</h1>
          ) : top ? (
            <h1 className="h1 mt-3">{kDate(ev.date, ev.weekday)} {kHour(f.window.startHour)},<br />관객은 <span className="lampmark">{top.name}</span>{ro(top.name)} 향합니다</h1>
          ) : <h1 className="h1 mt-3">이 공연은 아직 예보가 없습니다</h1>}
          <p className="mt-3 text-[15px] leading-7 text-white/80">
            {isPast
              ? f.hits !== null ? `공연 전 자료만으로 만든 예보를 실제 이동과 비교했습니다. 평소 패턴대로 찍었다면 ${f.naive.hits}곳입니다.` : "이 공연장의 첫 사례라 예보를 만들 자료가 없었습니다."
              : <>공연이 {kClock(endMin(ev))}쯤 끝납니다{ev.endAssumed ? "(추정)" : ""}. {top && topMult ? <>{when}, {top.name} 도착이 <b className="text-white">평소 {n(top.usual ?? 0)}건 → {n((top.usual ?? 0) + top.value)}건({fmtMult(topMult)})</b>으로 늘어납니다.</> : top ? <>{when}, {top.name} 도착이 <b className="text-white">평소보다 +{n(top.value)}건</b> 늘어납니다.</> : "끝난 뒤 한 시간 동안 관객 이동이 몰립니다."}</>}
          </p>
        </div>
      </section>

      <div className="mt-4"><EventPicker events={events} current={ev} now={now} onPick={(id) => { setEvent(id); setMode("pred"); }} /></div>

      <Section title={m === "actual" ? "실제로 관객이 향한 동네" : m === "naive" ? "평소 이 시간에 많이 가는 동네" : "관객이 향할 동네 다섯 곳"} sub={`${kDate(ev.date, ev.weekday)} ${when} · 공연이 끝난 뒤 첫 한 시간, 관객이 향하는 방향과 규모`}>
        {isPast && (
          <div className="mb-3 grid grid-cols-3 gap-2" role="tablist" aria-label="보기 전환">
            {([["pred", "예보"], ["actual", "실제"], ["naive", "평소 패턴"]] as [Mode, string][]).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={m === k} disabled={k === "pred" && f.predicted.length === 0} onClick={() => setMode(k)} className="chip disabled:opacity-40">{label}</button>
            ))}
          </div>
        )}
        <div className="card overflow-hidden lg:grid lg:grid-cols-[1.3fr_1fr]">
          <ForecastMap rail={rt ? { key: `${routes.byEvent[ev.id]}`, stations: routes.stations, segs: rt.segs, stops: rt.stops, bus: (routes.bus[ev.venue] ?? []).filter((b) => buses.some((x) => x.no === b.no)), busSel: bus?.no, labels: [...new Set([...rt.branches.slice(0, 3).flatMap((b) => [b.board, b.toward[0]]), ...rows.flatMap((p) => (rt.dongs[p.dong]?.station ? [rt.dongs[p.dong].station!] : []))])].slice(0, 9) } : undefined}
            areas={rows.map((p) => { const way = rt?.dongs[p.dong]; return { dong: p.dong, name: p.name, level: p.level, rank: p.rank, via: way?.mode, weight: m === "naive" ? undefined : Math.max(p.value, 0), note: m === "naive" || p.usual === undefined ? undefined : `${n(p.usual)}→${n(p.usual + p.value)}건` }; })} venue={{ ...VENUE_POS[ev.venue], name: ev.venue }} className="h-72 rounded-none sm:h-96 lg:h-full lg:min-h-[420px]" />
          <ol className="divide-y divide-line px-5">
            {rows.map((p) => {
              const mm = m === "naive" ? null : mult(p.usual, p.value);
              const usual = p.usual ?? 0, total = usual + Math.max(p.value, 0);
              return (
                <li key={p.dong} className="py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="num flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy text-[14px] font-black text-white">{p.rank}</span>
                    <span className="flex-1 text-[16px] font-extrabold leading-6">{p.name}{p.gu && <span className="ml-1.5 text-[13px] font-semibold text-ink-3">{p.gu}</span>}</span>
                    {isPast && m === "pred" ? <Tag tone={actualSet.has(p.dong) ? "ok" : "demo"}>{actualSet.has(p.dong) ? "맞음" : "빗나감"}</Tag> : mm ? <span className="num text-[19px] font-black leading-6">{fmtMult(mm)}</span> : m !== "naive" && <span className="num text-[15px] font-black">+{n(p.value)}건</span>}
                  </div>
                  {m !== "naive" && (
                    <div className="ml-11 mt-2">
                      <div className="flex h-3.5 overflow-hidden rounded-full bg-night-3" role="img" aria-label={`평소 ${n(usual)}건에서 ${n(total)}건으로`}>
                        <div className="h-full bg-[#c4cad3]" style={{ width: `${(usual / maxTotal) * 100}%` }} />
                        <div className="h-full bg-amber" style={{ width: `${(Math.max(p.value, 0) / maxTotal) * 100}%` }} />
                      </div>
                      <p className="num mt-1 text-[13px] text-ink-2">평소 {n(usual)}건 → <b className="text-ink">{n(total)}건</b>{p.share ? <span className="text-ink-3"> · 늘어난 이동의 {(p.share * 100).toFixed(1)}%가 이곳으로</span> : null}</p>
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
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><b className="text-ink">지도</b><span className="flex items-center gap-1.5"><i className="num inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-ink text-[10px] font-bold not-italic text-white">1</i>번호에 올리거나 누르면 동네 이름과 건수</span><span className="flex items-center gap-1.5"><svg width="28" height="10" aria-hidden><line x1="0" y1="5" x2="19" y2="5" stroke="#e03131" strokeWidth="2.5" strokeDasharray="5 3" /><path d="M18 0.5l9 4.5-9 4.5z" fill="#e03131" /></svg>{rt ? "걸어서 가는 방향" : "관객이 향하는 방향"}</span>{rt && <span className="flex items-center gap-1.5"><svg width="30" height="10" aria-hidden><line x1="1" y1="5" x2="29" y2="5" stroke={LINE_COLOR[rt.branches[0]?.line ?? 5]} strokeWidth="6" strokeLinecap="round" /></svg>지하철 경로(굵을수록 많이 지나감, 흰 점선이 흐르는 쪽이 가는 방향)</span>}{buses.length > 0 && <span className="flex items-center gap-1.5"><svg width="26" height="10" aria-hidden><line x1="1" y1="5" x2="25" y2="5" stroke="#2f9e6b" strokeWidth="2" strokeDasharray="3 4" strokeLinecap="round" /></svg>공연장 앞에서 타는 시내버스</span>}{STEPS.map(([, c, l]) => <span key={l} className="flex items-center gap-1.5"><i className="inline-block h-3 w-4 rounded-[3px]" style={{ background: c }} />{l}</span>)}</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><b className="text-ink">막대</b><span className="flex items-center gap-1.5"><i className="inline-block h-3 w-5 rounded-full bg-[#c4cad3]" />평소(공연 없는 날)</span><span className="flex items-center gap-1.5"><i className="inline-block h-3 w-5 rounded-full bg-amber" />공연일에 늘어나는 만큼</span></p>
          </div>
        )}
        {bus && (
          <div className="mt-3 rounded-2xl bg-night-3 p-4">
            <p className="text-[13px] font-bold text-ink">공연장 앞에서 타는 버스 <span className="font-medium text-ink-3">· {bus.stop} 정류장(공연장에서 걸어서 {bus.walkMin}분) · 번호를 누르면 지도에 노선이 굵게 보입니다</span></p>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="버스 노선">
              {buses.map((b) => <button key={b.no} type="button" aria-pressed={b.no === bus.no} onClick={() => setBusPick(b.no)} className="num min-h-[40px] rounded-full bg-white px-3.5 text-[14px] font-extrabold text-ink aria-pressed:bg-[#2f9e6b] aria-pressed:text-white">{b.no}</button>)}
            </div>
            <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {bus.dongs.map((d) => (
                <li key={d.dong} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 text-[14px]">
                  <span><b>{d.name}</b><span className="num ml-1.5 text-[13px] text-ink-2">{d.stops}정거장</span></span>
                  <span className="num text-[13px] font-bold text-navy">예상 이동 +{n(d.value)}건</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[12px] leading-5 text-ink-3">{bus.no}번이 15정거장 안에 서는 동네 가운데 예상 이동이 큰 곳입니다. 건수는 그 동네로 가는 전체 예상 이동이고, 이 버스를 탄 사람 수가 아닙니다.</p>
          </div>
        )}
        <p className="mt-2 text-[13px] leading-6 text-ink-3">{ev.venue}이 있는 동네에서 출발해 그 동네에 도착한 내국인 이동 건수입니다(서울시·KT 통신 데이터). {isPast ? "평소는 공연 없는 같은 요일 비교일의 중앙값입니다." : `2024년 ${ev.venue} 공연 ${f.trainEventIds.length}일의 평균으로 예보합니다.`} 이동 건수는 가게 손님 수와 다릅니다.{isPast && ev.venue !== "KSPO DOME" ? " 고척스카이돔은 참고 비교이며 채점 9일(KSPO DOME)에 넣지 않았습니다." : ""}</p>
      </Section>

      {rt && (
        <Section title="관객이 지나가는 길목" sub="지하철 노선을 따라, 어느 방향으로 얼마나 가고 어느 동네 앞을 지나가는지">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {rt.branches.filter((b) => b.flow >= 20).slice(0, 3).map((b) => (
              <div key={b.first} className="card p-4">
                <p className="flex items-center gap-2 text-[13px] font-bold text-ink-2"><span className="rounded-full px-2 py-0.5 text-[12px] font-extrabold text-white" style={{ background: LINE_COLOR[b.line] }}>{b.line}호선</span>{b.toward.join("·")} 방향</p>
                <p className="num mt-1.5 text-[24px] font-black leading-8">+{n(b.flow)}<span className="text-[14px] font-bold">건</span></p>
                <p className="text-[12px] text-ink-3">{b.board}역 탑승 · 공연장에서 걸어서 {b.boardWalk}분</p>
              </div>
            ))}
            {rt.total.walk > 0 && (
              <div className="card p-4">
                <p className="flex items-center gap-2 text-[13px] font-bold text-ink-2"><span className="rounded-full bg-warn px-2 py-0.5 text-[12px] font-extrabold text-white">걸어서</span>가까운 동네</p>
                <p className="num mt-1.5 text-[24px] font-black leading-8">+{n(rt.total.walk)}<span className="text-[14px] font-bold">건</span></p>
                <p className="text-[12px] text-ink-3">공연장에서 걸어서 25분 안</p>
              </div>
            )}
          </div>
          <div className="card mt-3 px-5 py-2">
            <ol className="divide-y divide-line">
              {(moreAlong ? rt.along : rt.along.slice(0, 6)).map((x) => (
                <li key={x.dong} className="grid grid-cols-[1fr_auto] items-center gap-x-3 py-3">
                  <p className="text-[15px] font-extrabold leading-6">{x.name}<span className="ml-1.5 text-[13px] font-semibold text-ink-3">{x.gu} · {x.stations.slice(0, 2).map((s) => `${s}역`).join("·")}</span></p>
                  <p className="num text-right text-[15px] font-black">+{n(x.pass)}건<span className="ml-1 text-[12px] font-semibold text-ink-3">지나감</span></p>
                  <div className="col-span-2 mt-1.5 flex items-center gap-2">
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-night-3"><div className="h-full rounded-full bg-amber" style={{ width: `${(x.pass / Math.max(rt.along[0]?.pass ?? 1, 1)) * 100}%` }} /></div>
                    <span className="num w-[92px] shrink-0 text-right text-[12px] text-ink-3">{x.alight > 0 ? `이 동네 도착 +${n(x.alight)}건` : ""}</span>
                  </div>
                </li>
              ))}
            </ol>
            {rt.along.length > 6 && <button type="button" className="min-h-[44px] w-full text-[14px] font-bold text-navy" onClick={() => setMoreAlong((x) => !x)}>{moreAlong ? "접기" : `길목 동네 ${rt.along.length - 6}곳 더 보기`}</button>}
          </div>
          <p className="mt-2 text-[13px] leading-6 text-ink-3">이 동네의 역을 지나가는 예상 이동입니다. 길목에 있는 가게는 이 숫자를 보고 &ldquo;가는 길에 들르는&rdquo; 관객을 위한 홍보와 티켓 혜택을 준비할 수 있습니다. 생활이동 자료에는 탄 수단이 없어, 건수는 수단을 가리지 않은 값이고 경로는 지하철 1~9호선의 가장 빠른 길로 그렸습니다{rt.total.other > 0 ? `(역이 먼 동네 +${n(rt.total.other)}건은 제외)` : ""}.</p>
        </Section>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Link href="/merchant" className="card flex items-center gap-4 p-5 transition hover:-translate-y-0.5">
          <Icon name="shop" size={64} />
          <span className="flex-1"><b className="block text-[17px] font-black">가게 사장님</b><span className="text-[14px] text-ink-2">이 예보로 그날 장사 준비하기</span></span>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber text-lg font-black text-white" aria-hidden>→</span>
        </Link>
        <Link href="/audience" className="card flex items-center gap-4 p-5 transition hover:-translate-y-0.5">
          <Icon name="audience" size={64} />
          <span className="flex-1"><b className="block text-[17px] font-black">공연 관객</b><span className="text-[14px] text-ink-2">막차 전에 들를 가게 고르기</span></span>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber text-lg font-black text-white" aria-hidden>→</span>
        </Link>
      </div>

      <Section title="얼마나 맞나요?" sub="2024년 KSPO DOME 공연 9일을, 그 공연 전 자료만으로 예보해 채점했습니다">
        <div className="card p-5">
          {([["프로젝트180 예보", v.meanHits60, "#2468f2"], ["평소 패턴대로 찍기", v.meanHitsNaive, "#c4cad3"]] as [string, number, string][]).map(([label, val, color]) => (
            <div key={label} className="mb-4 last:mb-0">
              <p className="flex items-baseline justify-between"><span className="text-[15px] font-bold">{label}</span><span className="num text-[14px] text-ink-2">5곳 중 <b className="text-[22px] font-black text-ink">{val.toFixed(1)}</b>곳</span></p>
              <div className="mt-1.5 h-4 overflow-hidden rounded-full bg-night-3"><div className="h-full rounded-full" style={{ width: `${(val / 5) * 100}%`, background: color }} /></div>
            </div>
          ))}
          <p className="mt-4 text-[14px] leading-6 text-ink-2">9일 가운데 <b className="text-ink">{v.winTieLoss[0]}일은 예보가 앞섰고 {v.winTieLoss[1]}일은 같았습니다</b>(뒤진 날 {v.winTieLoss[2]}일). 공연장 한 곳, 9일뿐인 작은 시험입니다. <Link href="/data" className="font-bold underline">날짜별 결과와 한계</Link></p>
        </div>
      </Section>

      <Section title="누가 오나요?" right={<Tag tone="demo">AI 추정</Tag>}>
        <div className="card p-5">
          {a ? (
            <>
              <div className="flex flex-wrap gap-2">
                <Tag tone="amber">{a.inferred.genderSkew}</Tag><Tag tone="amber">{a.inferred.ageBands.join("·")}</Tag><Tag tone="amber">외국인 {a.inferred.foreignLevel}</Tag><Tag>{a.inferred.companion}</Tag>
              </div>
              {a.measured && fs != null && (
                <p className="mt-3 rounded-2xl bg-night-3 p-4 text-[14px] leading-6"><Tag tone="ok">실제 기록</Tag> 이날 공연 직후 늘어난 이동 가운데 <b>외국인이 {Math.round(fs * 100)}%</b>였습니다(단기 체류 외국인 {Math.round(a.measured.shortTermForeign.event).toLocaleString()}건, 평소 {Math.round(a.measured.shortTermForeign.control).toLocaleString()}건).{a.check && <> AI 추정과 {a.check.foreignLevelMatched ? "일치합니다" : "달랐습니다"}.</>}</p>
              )}
            </>
          ) : <p className="text-ink-3">관객 추정이 없습니다.</p>}
        </div>
      </Section>

      <Section title="언제 몰리나요?" sub={isPast ? "이 공연의 실제 기록" : "지난 공연들의 평균"}>
        <div className="card p-5">
          {o0 && o0.usual !== undefined && (
            <p className="text-[16px] font-extrabold leading-7">예보 구간 한 시간, 공연장 동네를 떠나는 이동이<br /><span className="num">평소 {n(o0.usual)}건 → <span className="hl">{n(o0.usual + o0.value)}건</span></span>{outMult && <span className="num"> ({fmtMult(outMult)})</span>}</p>
          )}
          <div className="mt-5 flex h-48 items-end gap-3">
            {(() => { const mx = Math.max(...f.outflow.map((o) => Math.max(o.usual ?? 0, (o.usual ?? 0) + o.value)), 1); return f.outflow.map((o) => {
              const hour = (f.window.startHour + o.offset + 24) % 24;
              const u = o.usual ?? 0, e = Math.max(0, u + o.value);
              return (
                <div key={o.offset} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className={`num text-[12px] ${o.offset === 0 ? "font-black text-navy" : "font-semibold text-ink-3"}`}>{n(e)}</span>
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
          <p className="mt-2 text-[14px] leading-6 text-ink-2">공연이 끝나면 두 시간쯤 이동이 몰립니다. 그중 어디로 가는지는 <b className="text-ink">첫 한 시간</b>이 잘 맞습니다(5곳 중 {v.meanHits60.toFixed(1)}곳, 그 뒤 두 시간은 {v.meanHits60to180.toFixed(1)}곳). 그래서 첫 한 시간만 예보합니다.</p>
        </div>
      </Section>

      {isKspo && (
        <Section title="왜 방이동 골목인가요?">
          <div className="grid grid-cols-3 gap-3">
            {([[pilot.openCount.toLocaleString(), "곳", "방이1·2동에서 영업 중인 음식점"], [String(Math.round((pilot.night["11710562"]?.foodNightShare ?? 0) * 100)), "%", "방이2동 음식점 매출 중 밤 9~12시"], [((pilot.night["11710566"]?.foodNightShare ?? 0) * 100).toFixed(1), "%", "공연장이 있는 오륜동의 밤 매출"]] as [string, string, string][]).map(([n, u, t], i) => (
              <div key={t} className="card p-4"><p className={`num text-[23px] font-black leading-8 ${i === 2 ? "text-ink-3" : "text-navy"}`}>{n}<span className="text-[14px]">{u}</span></p><p className="mt-1 text-[12px] leading-5 text-ink-2">{t}</p></div>
            ))}
          </div>
          <p className="mt-3 text-[14px] leading-7 text-ink-2">공연장 바로 옆 동네는 밤 장사가 거의 없습니다. 관객이 지나가는 방이동 골목은 밤 장사를 하지만, <b className="text-ink">공연이 언제 끝나고 사람이 얼마나 올지</b> 미리 알 방법이 없었습니다.</p>
        </Section>
      )}
      <DemoSteps at={1} />
    </div>
  );
}
