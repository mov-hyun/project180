"use client";
import Link from "next/link";
import { useState } from "react";
import type { DongStat, Ev, Forecast, Shop, Validation } from "@/lib/types";
import { dday, kClock, kDate, endMin, fmtMult, mult } from "@/lib/calc";
import { aggregate } from "@/lib/agg";
import { useEvent } from "@/lib/event";
import { useStore } from "@/lib/store";
import EventPicker from "./EventPicker";
import DemoSteps from "./DemoSteps";
import { Icon, Section, Tag } from "./ui";

const flow = (p: { usual?: number; value: number }) => {
  const m = mult(p.usual, p.value);
  return m ? `평소 ${Math.round(p.usual ?? 0)}건 → ${Math.round((p.usual ?? 0) + p.value)}건 (${fmtMult(m)})` : `+${Math.round(p.value)}건`;
};

export default function ReportView({ events, forecasts, validation, shops, openCount, night }: { events: Ev[]; forecasts: Forecast[]; validation: Validation; shops: Shop[]; openCount: number; night: Record<string, DongStat> }) {
  const { ev, now, setEvent } = useEvent(events, { kspoOnly: true, keepPast: true });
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
  const byDong = ["방이1동", "방이2동"].map((d) => { const rs = agg.rows.filter((r) => r.shop.dongName === d); return { d, reg: rs.filter((r) => r.registered).length, pre: rs.reduce((a, r) => a + r.preselect, 0), vis: rs.reduce((a, r) => a + r.linked + r.walkin, 0) }; });
  const actualSet = new Set((f?.actual ?? []).map((x) => x.dong));
  const max = Math.max(t.preselect, 1);
  const funnel: [string, string, number, string, string][] = [["shop", "준비한 가게", t.registered, "곳", "#2468f2"], ["audience", "미리 고른 관객", t.preselect, "명", "#2468f2"], ["visit-check", "QR로 확인한 방문", visits, "명", "#0c8f5a"]];

  return (
    <div className="mx-auto max-w-2xl">
      <div className="no-print">
        <div className="flex items-center gap-3"><Icon name="report" size={56} /><h1 className="text-[22px] font-black leading-8 tracking-tight">공연 다음 날,<br />구청·공연장이 받는 한 장</h1></div>
        <p className="mt-2 text-[15px] text-ink-2">가게 몇 곳이 준비했고, 관객 몇 명이 골랐고, 실제로 몇 명이 왔는지.</p>
        <div className="mt-5"><EventPicker events={events} current={ev} now={now} onPick={setEvent} kspoOnly keepPast /></div>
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
            <h2 className="mt-1 text-[20px] font-black leading-8 tracking-tight">{ev.artist}<br />{kDate(ev.date, ev.weekday)} · {ev.venue}</h2>
            <p className="mt-1 text-[14px] text-ink-2">{kClock(endMin(ev))} 종료{ev.endAssumed ? "(추정)" : ""} · 방이1·2동</p>
          </div>
          <button type="button" className="btn btn-ghost no-print min-h-[44px] shrink-0 px-4 text-[14px]" onClick={() => window.print()}>PDF 저장</button>
        </header>

        {isPast ? (
          <p className="mt-5 rounded-2xl bg-night-3 p-4 text-[14px] leading-7 text-ink-2">2024년 공연에는 서비스 운영 기록이 없어 <b className="text-ink">예보가 맞았는지</b>만 보여 드립니다. 준비·선택·방문 숫자는 다가오는 공연에서 볼 수 있습니다.</p>
        ) : (
          <>
            <p className="mt-5 text-[17px] font-extrabold leading-8">가게 <span className="hl">{t.registered}곳</span>이 준비했고({t.confirmed}곳 연장영업 확정), 관객 <span className="hl">{t.preselect}명</span>이 미리 골랐고, <span className="hl">{visits}명</span>의 방문을 QR로 확인했습니다.</p>
            <div className="mt-5 space-y-4">
              {funnel.map(([icon, label, n, unit, color], i) => (
                <div key={label} className="flex items-center gap-3">
                  <Icon name={icon} size={40} />
                  <div className="flex-1">
                    <p className="flex items-baseline justify-between"><span className="text-[15px] font-bold">{label}</span><span className="num text-[22px] font-black leading-7">{n.toLocaleString()}<span className="text-[14px]">{unit}</span></span></p>
                    <div className="mt-1 h-3 overflow-hidden rounded-full bg-night-3"><div className="h-full rounded-full" style={{ width: `${i === 0 ? (t.registered / Math.max(t.shops, 1)) * 100 : Math.max(2, (n / max) * 100)}%`, background: color }} /></div>
                    <p className="mt-1 text-[12px] text-ink-3">{i === 0 ? `시연 상점 ${t.shops}곳 중 · 이 권역 영업 음식점 ${openCount.toLocaleString()}곳` : i === 1 ? "막차 전에 들를 가게를 미리 고른 사람" : t.conv === null ? "가게 QR로 확인" : `가게 QR로 확인 · 미리 고른 사람의 ${Math.round(t.conv * 100)}%가 방문`}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-5 rounded-2xl bg-night-3 p-4 text-[13px] leading-6 text-ink-2"><Tag tone="demo">시연 숫자</Tag> 가상 상점 {t.shops}곳에 넣어 둔 예시 기록과 이 기기에서 만든 기록을 더한 값입니다. 실제 운영 실적이 아닙니다.{notYet && after ? " 공연이 끝난 다음 날을 가정해 보여 드립니다." : ""}</p>

            <Section title="동네별로 보면">
              <div className="grid gap-3 sm:grid-cols-2">
                {byDong.map((d) => {
                  const sc = f?.predicted.find((p) => p.name === d.d);
                  const ns = Object.values(night).find((n) => n.dongName === d.d);
                  return (
                    <div key={d.d} className="rounded-2xl bg-night-3 p-4">
                      <p className="flex items-center justify-between"><b className="text-[17px] font-black">{d.d}</b>{sc ? <span className="num text-[14px] font-black">{flow(sc)}</span> : <Tag>5곳 밖</Tag>}</p>
                      <p className="mt-2 text-[15px] leading-7">준비 <b>{d.reg}곳</b> · 선택 <b>{d.pre}명</b> · 방문 <b>{d.vis}명</b></p>
                      {ns && <p className="text-[12px] text-ink-3">평소 음식점 매출의 {Math.round(ns.foodNightShare * 100)}%가 밤 9~12시</p>}
                    </div>
                  );
                })}
              </div>
            </Section>

            <Section title="준비한 가게">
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

        <Section title={isPast ? "예보는 맞았나" : "이 공연의 예보"} right={isPast && f?.hits != null ? <Tag tone="ok">5곳 중 {f.hits}곳 맞음</Tag> : undefined}>
          {f && f.predicted.length > 0 ? (
            <ol className="divide-y divide-line">
              {f.predicted.map((p) => (
                <li key={p.dong} className="flex min-h-[52px] items-center gap-3"><span className="num flex h-7 w-7 items-center justify-center rounded-full bg-navy text-[13px] font-black text-white">{p.rank}</span><span className="flex-1 text-[15px] font-bold">{p.name} <span className="text-[13px] font-medium text-ink-3">{p.gu}</span></span>{isPast ? <Tag tone={actualSet.has(p.dong) ? "ok" : "demo"}>{actualSet.has(p.dong) ? "맞음" : "빗나감"}</Tag> : <span className="num text-[14px] font-black">{flow(p)}</span>}</li>
              ))}
            </ol>
          ) : <p className="text-ink-3">앞선 사례가 없어 예보를 만들지 않은 공연입니다.</p>}
          {isPast && f?.actual && <p className="mt-3 text-[14px] text-ink-2">실제로 많이 향한 곳: {f.actual.map((x) => x.name).join(" · ")}{f.naive.hits !== null ? ` (평소 패턴대로 찍었다면 ${f.naive.hits}곳)` : ""}</p>}
          {!isPast && <p className="mt-3 text-[13px] leading-6 text-ink-3">예보가 맞았는지는 서울시 생활이동 자료가 공개된 뒤(보통 다음 달) 이 리포트에 채워집니다. 2024년 KSPO DOME 9일 시험에서는 5곳 중 평균 {v.meanHits60.toFixed(1)}곳을 맞혔습니다.</p>}
        </Section>

        <footer className="mt-6 border-t border-line pt-4 text-[12px] leading-6 text-ink-3">
          출처: 수도권 생활이동(서울특별시·KT, 서울시 통신데이터, 대상 2024-01~2025-03 중 71일, 수집 2025-11~2026-12) · 상권분석서비스 추정매출(서울특별시, 대상 2026년 2분기, 수집 2026-11) · 음식점 인허가(송파구)·첫차막차(서울교통공사), 2026-12-18 수집. 선택·방문 인원은 가게별 인원 합계이고, 이동 건수는 손님 수나 매출과 다릅니다.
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
