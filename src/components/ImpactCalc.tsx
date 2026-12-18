"use client";
import { useState } from "react";
import { More } from "./ui";

export type ImpactBase = { key: string; label: string; trips: number }[];
const RATE = [5, 10, 20, 30], SPEND = [10000, 15000, 25000], DAYS = [60, 100, 130];
const won = (x: number) => (x >= 1e8 ? `${(x / 1e8).toFixed(x >= 1e9 ? 0 : 1)}억 원` : `${Math.round(x / 1e4).toLocaleString("ko-KR")}만 원`);

/** 자치구·공연장용 가정 계산: 늘어나는 이동 × 들르는 비율 × 1인 지출 × 연 공연일 */
export default function ImpactCalc({ base, venue }: { base: ImpactBase; venue: string }) {
  const [b, setB] = useState(base[base.length - 1].key);
  const [rate, setRate] = useState(10);
  const [spend, setSpend] = useState(15000);
  const [days, setDays] = useState(100);
  const trips = base.find((x) => x.key === b)!.trips;
  const per = trips * (rate / 100) * spend, year = per * days, vat = year / 11;
  const row = "mt-3 flex flex-wrap items-center gap-1.5", lab = "w-full text-[13px] font-bold text-ink-2 sm:w-[132px]";
  const chip = "chip min-h-[40px] px-3.5 text-[13px]";
  return (
    <div className="card p-5">
      <div className="grid grid-cols-3 gap-2 text-center">
        {([["공연 한 번", won(per)], [`한 해 ${days}일`, won(year)], ["부가가치세 환산", won(vat)]] as [string, string][]).map(([k, v], i) => (
          <div key={k} className={`rounded-2xl p-3 ${i === 1 ? "bg-navy text-white" : "bg-night-3"}`}><p className={`text-[12px] font-semibold ${i === 1 ? "text-white/80" : "text-ink-3"}`}>{k}</p><p className="num mt-0.5 text-[19px] font-extrabold leading-7 sm:text-[22px]">{v}</p></div>
        ))}
      </div>
      <p className="num mt-3 text-[13px] text-ink-2">공연 뒤 두 시간에 늘어나는 이동 <b className="text-ink">{Math.round(trips).toLocaleString("ko-KR")}건</b> × 가게에 들르는 비율 <b className="text-ink">{rate}%</b> × 한 사람 <b className="text-ink">{spend.toLocaleString("ko-KR")}원</b></p>
      <div className={row}><span className={lab}>어디까지 셀까요</span>{base.map((x) => <button key={x.key} type="button" aria-pressed={b === x.key} onClick={() => setB(x.key)} className={chip}>{x.label}</button>)}</div>
      <div className={row}><span className={lab}>가게에 들르는 비율</span>{RATE.map((x) => <button key={x} type="button" aria-pressed={rate === x} onClick={() => setRate(x)} className={chip}>{x}%</button>)}</div>
      <div className={row}><span className={lab}>한 사람이 쓰는 돈</span>{SPEND.map((x) => <button key={x} type="button" aria-pressed={spend === x} onClick={() => setSpend(x)} className={chip}>{x.toLocaleString("ko-KR")}원</button>)}</div>
      <div className={row}><span className={lab}>한 해 공연일</span>{DAYS.map((x) => <button key={x} type="button" aria-pressed={days === x} onClick={() => setDays(x)} className={chip}>{x}일</button>)}</div>
      <More label="계산 방법">늘어나는 이동은 {venue} 지난 공연일 평균(서울시·KT 생활이동, 공연이 끝난 뒤 두 시간)입니다. 들르는 비율과 한 사람이 쓰는 돈은 직접 고르는 가정이고, 실제 값은 다음 날 리포트의 QR 방문 확인으로 채워 갑니다. 부가가치세는 매출의 11분의 1(일반과세 기준)로 환산했습니다.</More>
    </div>
  );
}
