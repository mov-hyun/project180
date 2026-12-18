"use client";
import Link from "next/link";
import { useState } from "react";
import type { DongStat, Ev, Forecast, LivePop as Live, Shop, Validation } from "@/lib/types";
import { dday, kClock, kDate, endMin, fmtMult, mult } from "@/lib/calc";
import { aggregate } from "@/lib/agg";
import { useEvent } from "@/lib/event";
import { useStore } from "@/lib/store";
import EventPicker from "./EventPicker";
import DemoSteps from "./DemoSteps";
import LivePop from "./LivePop";
import { Icon, Section, Tag, More, SwapNote } from "./ui";

const flow = (p: { usual?: number; value: number }) => {
  const m = mult(p.usual, p.value);
  if (p.usual === undefined) return `+${Math.round(p.value)}건`;
  return `평소 ${Math.round(p.usual)}건 → ${Math.round(p.usual + p.value)}건${m ? ` (${fmtMult(m)})` : ""}`;   // 평소 20건 미만이면 배수가 부풀어 보여 건수만 적는다
};

export default function ReportView({ events, forecasts, validation, shops, openCount, night, live = {}, estFemale = {} }: { live?: Record<string, Live>; estFemale?: Record<string, number>; events: Ev[]; forecasts: Forecast[]; validation: Validation; shops: Shop[]; openCount: number; night: Record<string, DongStat> }) {
  const { ev, swappedFrom, now, setEvent } = useEvent(events, { kspoOnly: true, keepPast: true });
  const st = useStore();
  const [after, setAfter] = useState(true);
  const f = forecasts.find((x) => x.eventId === ev.id);
  const isPast = ev.kind === "past";
  const notYet = !isPast && now !== null && dday(ev.date, now) >= 0;
  const agg = aggregate(ev, shops, st, now ?? new Date(ev.date), after);
  const t = agg.total;
  const visits = t.linked + t.walkin;
  const v = validation.byPopulation.find((b) => b.population === "domestic")!;
  const regRows = agg.rows.filter((r) => r.registered).sort((a, b) => Number(b.local) - Number(a.local) || b.preselect - a.preselect);
  const byDong = ["방이1동", "방이2동", "귀갓길 길목 역"].map((d) => { const rs = agg.rows.filter((r) => (d === "귀갓길 길목 역" ? !!r.shop.via : !r.shop.via && r.shop.dongName === d)); return { d, reg: rs.filter((r) => r.registered).length, pre: rs.reduce((a, r) => a + r.preselect, 0), vis: rs.reduce((a, r) => a + r.linked + r.walkin, 0) }; });
  // 당일 실시간 인구: 이 공연 기록이 없으면 같은 공연의 앞선 회차 기록을 보여 준다
  //  그것도 없으면 같은 공연장에서 가장 최근에 기록한 공연
  const liveOf = live[ev.id] ? ev : events.filter((e) => live[e.id] && e.title === ev.title && e.date < ev.date).sort((a, b) => b.date.localeCompare(a.date))[0]
    ?? events.filter((e) => live[e.id] && e.venue === ev.venue && e.date < ev.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  const actualSet = new Set((f?.actual ?? []).map((x) => x.dong));
  const max = Math.max(t.preselect, 1);
  const funnel: [string, string, number, string, string][] = [["shop", "준비한 가게", t.registered, "곳", "#2468f2"], ["audience", "미리 고른 관객", t.preselect, "명", "#2468f2"], ["visit-check", "QR로 확인한 방문", visits, "명", "#0c8f5a"]];

  return (
    <div className="mx-auto max-w-2xl">
      <div className="no-print">
        <div className="flex items-center gap-3"><Icon name="report" size={56} /><h1 className="text-[22px] font-extrabold leading-8 tracking-tight">공연 다음 날,<br />구청·공연장이 받는 한 장</h1></div>
        <p className="mt-2 text-[15px] text-ink-2">가게 몇 곳이 준비했고, 관객 몇 명이 골랐고, 실제로 몇 명이 왔는지.</p>
        <div className="mt-5"><EventPicker events={events} current={ev} now={now} onPick={setEvent} kspoOnly keepPast />{swappedFrom && <SwapNote from={swappedFrom} to={ev} what="리포트" />}</div>
        {notYet && (
          <div className="mt-3 grid grid-cols-2 gap-2" role="tablist" aria-label="시점">
            <button type="button" role="tab" aria-selected={after} className="chip" onClick={() => setAfter(true)}>공연 다음 날(시연)</button>
            <button type="button" role="tab" aria-selected={!after} className="chip" onClick={() => setAfter(false)}>지금(공연 전)</button>
          </div>
        )}
      </div>

      <article className="card mt-5 p-6 print:border-0 print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="text-[13px] font-bold text-ink-3">프로젝트180 공연일 골목 리포트</p>
            <h2 className="mt-1 text-[20px] font-extrabold leading-8 tracking-tight">{ev.artist}<br />{kDate(ev.date, ev.weekday)} · {ev.venue}</h2>
            <p className="mt-1 text-[14px] text-ink-2">{kClock(endMin(ev))} 종료{ev.endAssumed ? "(추정)" : ""} · 공연장 근처 + 귀갓길 길목 역</p>
          </div>
          <button type="button" className="btn btn-ghost no-print min-h-[44px] shrink-0 px-4 text-[14px]" onClick={() => window.print()}>PDF 저장</button>
        </header>

        {isPast ? (
          <p className="mt-5 rounded-2xl bg-night-3 p-4 text-[14px] leading-7 text-ink-2">지난 공연에는 서비스 운영 기록이 없어 <b className="text-ink">예보가 맞았는지</b>만 보여 드립니다. 준비·선택·방문 숫자는 다가오는 공연에서 볼 수 있습니다.</p>
        ) : (
          <>
            <p className="mt-5 text-[17px] font-extrabold leading-8">가게 <span className="hl">{t.registered}곳</span>이 준비했고({t.confirmed}곳 연장영업 확정), 관객 <span className="hl">{t.preselect}명</span>이 미리 골랐고, QR 확인 <span className="hl">{t.scans}건</span>에 <span className="hl">{visits}명</span>이 방문했습니다.</p>
            <div className="mt-5 space-y-4">
              {funnel.map(([icon, label, n, unit, color], i) => (
                <div key={label} className="flex items-center gap-3">
                  <Icon name={icon} size={40} />
                  <div className="flex-1">
                    <p className="flex items-baseline justify-between"><span className="text-[15px] font-bold">{label}</span><span className="num text-[22px] font-extrabold leading-7">{n.toLocaleString()}<span className="text-[14px]">{unit}</span></span></p>
                    <div className="mt-1 h-3 overflow-hidden rounded-full bg-night-3"><div className="h-full rounded-full" style={{ width: `${i === 0 ? (t.registered / Math.max(t.shops, 1)) * 100 : Math.max(2, (n / max) * 100)}%`, background: color }} /></div>
                    <p className="mt-1 text-[12px] text-ink-3">{i === 0 ? `시연 상점 ${t.shops}곳 중 · 이 권역 영업 음식점 ${openCount.toLocaleString()}곳` : i === 1 ? "막차 전에 들를 가게를 미리 고른 사람" : t.conv === null ? `QR 확인 ${t.scans}건 · 일행 포함 인원` : `QR 확인 ${t.scans}건 · 일행 포함 인원 · 미리 고른 사람의 ${Math.round(t.conv * 100)}%`}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-5 rounded-2xl bg-night-3 p-4 text-[13px] leading-6 text-ink-2"><Tag tone="demo">시연 숫자</Tag> 가상 상점 {t.shops}곳의 예시 기록 + 이 기기에서 만든 기록 · 실제 실적 아님{notYet && after ? " · 공연 다음 날을 가정" : ""}</p>

            <Section title="동네별로 보면">
              <div className="grid gap-3 sm:grid-cols-3">
                {byDong.map((d) => {
                  const sc = f?.predicted.find((p) => p.name === d.d);
                  const ns = Object.values(night).find((n) => n.dongName === d.d);
                  return (
                    <div key={d.d} className="rounded-2xl bg-night-3 p-4">
                      <p className="flex items-center justify-between"><b className="text-[17px] font-extrabold">{d.d}</b>{sc ? <span className="num text-[14px] font-extrabold">{flow(sc)}</span> : d.d === "귀갓길 길목 역" ? <Tag>역 16곳 주변</Tag> : <Tag>5곳 밖</Tag>}</p>
                      <p className="mt-2 text-[15px] leading-7">준비 <b>{d.reg}곳</b> · 선택 <b>{d.pre}명</b> · 방문 <b>{d.vis}명</b></p>
                      {ns && <p className="text-[12px] text-ink-3">평소 음식점 매출의 {Math.round(ns.foodNightShare * 100)}%가 밤 9~12시</p>}
                    </div>
                  );
                })}
              </div>
            </Section>

            <Section icon="shop" title="준비한 가게">
              <ul className="divide-y divide-line">
                {regRows.slice(0, 6).map((r) => (
                  <li key={r.shop.id} className="flex items-center gap-3 py-3">
                    <span className="flex-1"><b className="text-[15px]">{r.shop.name}</b>{r.local && <span className="ml-2"><Tag tone="amber">이 기기 등록</Tag></span>}<br /><span className="text-[13px] text-ink-3">{r.shop.category} · {r.shop.dongName}{r.extendedUntil ? ` · ${kClock(Number(r.extendedUntil.slice(0, 2)) * 60 + Number(r.extendedUntil.slice(3)))}까지` : ""}</span></span>
                    <span className="num text-right text-[14px] text-ink-2">선택 <b className="text-ink">{r.preselect}</b><br />방문 <b className="text-ink">{r.linked + r.walkin}</b></span>
                  </li>
                ))}
              </ul>
              {regRows.length > 6 && <p className="mt-2 text-[13px] text-ink-3">외 {regRows.length - 6}곳</p>}
              {regRows.length === 0 && <p className="text-ink-3">아직 준비를 등록한 가게가 없습니다.</p>}
            </Section>
          </>
        )}

        {liveOf && (
          <Section icon="crowd" title={liveOf.id === ev.id ? "공연장 일대 실제 인구" : liveOf.title === ev.title ? `같은 공연 ${kDate(liveOf.date, liveOf.weekday)} 회차의 실제 인구` : `가장 최근 기록 · ${kDate(liveOf.date, liveOf.weekday)} ${liveOf.artist} 공연의 실제 인구`} right={<Tag tone="ok">실측</Tag>}>
            <LivePop live={live[liveOf.id]} of={liveOf} ev={ev} estFemale={estFemale[liveOf.id]} />
          </Section>
        )}

        <Section icon={isPast ? "target" : "forecast"} title={isPast ? "예보는 맞았나" : "이 공연의 예보"} right={isPast && f?.hits != null ? <Tag tone="ok">5곳 중 {f.hits}곳 맞음</Tag> : undefined}>
          {f && f.predicted.length > 0 ? (
            <ol className="divide-y divide-line">
              {f.predicted.map((p) => (
                <li key={p.dong} className="flex min-h-[52px] items-center gap-3"><span className="num flex h-7 w-7 items-center justify-center rounded-full bg-navy text-[13px] font-extrabold text-white">{p.rank}</span><span className="flex-1 text-[15px] font-bold">{p.name} <span className="text-[13px] font-medium text-ink-3">{p.gu}</span></span>{isPast ? <Tag tone={actualSet.has(p.dong) ? "ok" : "demo"}>{actualSet.has(p.dong) ? "맞음" : "빗나감"}</Tag> : <span className="num text-[14px] font-extrabold">{flow(p)}</span>}</li>
              ))}
            </ol>
          ) : <p className="text-ink-3">앞선 사례가 없어 예보를 만들지 않은 공연입니다.</p>}
          {isPast && f?.actual && <p className="mt-3 text-[14px] text-ink-2">실제로 많이 향한 곳: {f.actual.map((x) => x.name).join(" · ")}{f.naive.hits !== null ? ` (평소 패턴대로 찍었다면 ${f.naive.hits}곳)` : ""}</p>}
          {!isPast && <More label="예보 채점은 언제 나오나요">예보가 맞았는지는 서울시 생활이동 자료가 공개된 뒤(보통 다음 달) 이 리포트에 채워집니다. 지난 공연·경기 {validation.evaluatedDays}일 시험에서는 5곳 중 평균 {v.meanHits60.toFixed(1)}곳을 맞혔습니다.</More>}
        </Section>

        <footer className="mt-6 border-t border-line pt-4 text-[12px] leading-6 text-ink-3">
          출처: 수도권 생활이동(서울특별시·KT, 2024-01~2025-12 중 102일) · 상권분석서비스 추정매출(서울특별시, 2026년 2분기) · 음식점 인허가(송파구)·첫차막차(서울교통공사), 2026-12-18 수집. 이동 건수는 손님 수·매출과 다릅니다.
        </footer>
      </article>

      <div className="no-print mt-5 grid gap-2 sm:grid-cols-2">
        <Link href="/policy" className="btn btn-primary">이 리포트로 무엇을 하나 →</Link>
        <Link href="/data" className="btn btn-ghost">데이터 출처와 한계</Link>
      </div>
      <DemoSteps at={5} />
    </div>
  );
}
