import type { Ev, LivePop as Live } from "@/lib/types";
import { endMin, kClock, kDate, toMin } from "@/lib/calc";

const man = (n: number) => (n >= 10000 ? `${(n / 10000).toFixed(1).replace(/\.0$/, "")}만` : `${Math.round(n / 1000)}천`);

/** 공연 당일 공연장 일대 실시간 인구(서울 실시간 도시데이터). 예보·추정 종료 시각이 실제와 맞았는지 보여 준다 */
export default function LivePop({ live, ev, of, estFemale }: { live: Live; /** 기록이 있는 공연 */ of: Ev; /** 지금 보고 있는 공연(같은 공연의 다른 날일 수 있다) */ ev: Ev; estFemale?: number }) {
  const s = live.series, t0 = Math.floor(s[0][0] / 60) * 60, t1 = Math.ceil(s[s.length - 1][0] / 60) * 60;
  const hi = Math.max(...s.map((p) => p[2])) * 1.12;
  const X = (t: number) => 34 + ((t - t0) / (t1 - t0)) * 276, Y = (v: number) => 108 - (v / hi) * 92;
  const mid = s.map(([t, a, b]) => `${X(t).toFixed(1)},${Y((a + b) / 2).toFixed(1)}`).join(" ");
  const band = [...s.map(([t, , b]) => `${X(t).toFixed(1)},${Y(b).toFixed(1)}`), ...[...s].reverse().map(([t, a]) => `${X(t).toFixed(1)},${Y(a).toFixed(1)}`)].join(" ");
  const start = toMin(of.start), end = endMin(of), enc = of.encore && of.encore.endMin > end ? of.encore.endMin : null;
  const hold = live.holdUntil, left = hold !== null && hold < s[s.length - 1][0];
  const nearEnc = left && enc !== null && Math.abs(hold - enc) < Math.abs(hold - end);
  const marks: [number, string, string][] = [[start, "시작", "#8b95a1"], [end, of.endAssumed ? "추정 종료" : "공식 종료", "#8b95a1"], ...(enc ? [[enc, "앵콜 예상", "#b98500"] as [number, string, string]] : [])];
  const ticks = Array.from({ length: (t1 - t0) / 60 + 1 }, (_, i) => t0 + i * 60);
  const y2030 = Math.round(live.ages["20"] + live.ages["30"]);
  const sameDay = of.id === ev.id;
  return (
    <div>
      {left ? (
        <p className="text-[17px] font-extrabold leading-8">
          <span className="hl">{kClock(hold)}</span>까지 약 {man(live.peak)} 명이 머물다, {kClock(s[s.length - 1][0])}에는 약 {man(live.last)} 명
        </p>
      ) : <p className="text-[17px] font-extrabold leading-8">공연 중 약 <span className="hl">{man(live.peak)} 명</span>{live.before ? ` · 공연 전 ${man(live.before)} 명` : ""}</p>}
      {left && <p className="mt-1 text-[14px] leading-6 text-ink-2">시작하고 <b className="num text-ink">{Math.floor((hold - start) / 60)}시간 {(hold - start) % 60 ? `${(hold - start) % 60}분` : ""}</b> 뒤부터 빠져나갔습니다. {nearEnc ? <>{of.endAssumed ? "추정" : "공식"} 종료({kClock(end)})가 아니라 <b className="text-ink">앵콜 포함 예상({kClock(enc!)})</b>에 가깝습니다.</> : <>{of.endAssumed ? "추정" : "공식"} 종료 {kClock(end)}과 {Math.abs(hold - end)}분 차이입니다.</>}{!sameDay && of.title === ev.title && <> 같은 공연 {kDate(ev.date, ev.weekday)} 회차를 준비할 때 참고하세요.</>}</p>}
      <svg viewBox="0 0 320 132" className="mt-3 w-full max-w-[560px]" role="img" aria-label={`${live.place} 실시간 인구: 공연 전 ${live.before ?? "-"}명, 공연 중 ${live.peak}명, 마지막 기록 ${live.last}명`}>
        {[0, 0.5, 1].map((k) => <g key={k}><line x1="34" x2="310" y1={Y((hi / 1.12) * k)} y2={Y((hi / 1.12) * k)} stroke="#e8ecf1" strokeWidth="1" /><text x="30" y={Y((hi / 1.12) * k) + 3} textAnchor="end" fontSize="9" fontWeight="600" fill="#8b95a1">{k ? man((hi / 1.12) * k) : "0"}</text></g>)}
        {marks.filter(([t]) => t >= t0 && t <= t1).map(([t, label, c], i) => <g key={label}><line x1={X(t)} x2={X(t)} y1={i === 2 ? 3 : 14} y2="108" stroke={c} strokeWidth="1" strokeDasharray="3 3" /><text x={X(t) - 3} y={i === 2 ? 9 : 21} textAnchor="end" fontSize="9" fontWeight="700" fill={c}>{label}</text></g>)}
        <polygon points={band} fill="#2468f2" opacity="0.16" />
        <polyline points={mid} fill="none" stroke="#2468f2" strokeWidth="2" strokeLinejoin="round" />
        {ticks.map((t) => <text key={t} x={X(t)} y="124" textAnchor="middle" fontSize="9" fontWeight="600" fill="#6b7684">{`${Math.floor(t / 60) % 24 || 24}시`}</text>)}
      </svg>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {([["여성 비율", `${Math.round(live.femalePct)}%`, estFemale !== undefined ? `공연 전 예상 ${estFemale}%` : "공연 중 평균"], ["20·30대", `${y2030}%`, "공연 중 평균"], ["다른 동네에서 온 사람", `${Math.round(live.nonResidentPct)}%`, "공연 중 평균"]] as const).map(([l, v, sub]) => (
          <div key={l} className="rounded-2xl bg-night-3 px-3 py-3"><p className="text-[12px] font-semibold text-ink-3">{l}</p><p className="num text-[22px] font-extrabold leading-8">{v}</p><p className="num text-[11px] leading-4 text-ink-3">{sub}</p></div>
        ))}
      </div>
      <p className="mt-3 text-[12px] leading-5 text-ink-3">{live.place} 일대 · {kDate(of.date, of.weekday)} {kClock(live.from)}~{kClock(live.to)} 5분 간격 수집 · 서울 실시간 도시데이터(서울특별시·KT). 통신 신호로 추정한 범위(옅은 띠)와 그 가운데 값(선)입니다.</p>
    </div>
  );
}
