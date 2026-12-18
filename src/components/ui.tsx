"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Ev } from "@/lib/types";
import { endMin, kClock, kHour, encoreOdds } from "@/lib/calc";

export const LEVEL_COLOR: Record<string, string> = { 상: "#2468f2", 중: "#8db4fa", 하: "#d3e3fd" };
/** 지도: 첫 한 시간에 늘어나는 이동 건수 → 색 농도 3단계 */
export const STEPS: [number, string, string][] = [[100, "#1d57d8", "+100건 이상"], [50, "#6f9df5", "+50~100건"], [0, "#bcd3fb", "+50건 미만"]];
export const LEVEL_WORD: Record<string, string> = { 상: "많이", 중: "꽤", 하: "조금" };
const LEVEL_N: Record<string, number> = { 상: 3, 중: 2, 하: 1 };

/** 등급을 글자 대신 막대 세 칸으로 */
export function LevelMeter({ level, word = true }: { level: string; word?: boolean }) {
  const n = LEVEL_N[level] ?? 0;
  return (
    <span className="inline-flex items-center gap-2" aria-label={`관객 이동 ${LEVEL_WORD[level] ?? ""}`}>
      <span className="flex items-end gap-[3px]">{[1, 2, 3].map((i) => <i key={i} className="w-[7px] rounded-sm" style={{ height: 8 + i * 5, background: i <= n ? "var(--color-amber)" : "var(--color-line)" }} />)}</span>
      {word && <span className="text-[14px] font-extrabold" style={{ color: level === "하" ? "#8b95a1" : "var(--color-amber)" }}>{LEVEL_WORD[level]}</span>}
    </span>
  );
}
export function LevelBadge({ level }: { level: string }) { return <LevelMeter level={level} />; }

export function Tag({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "amber" | "demo" | "ok" | "warn" | "navy" }) {
  const cls = { plain: "bg-night-3 text-ink-2", amber: "bg-tint text-navy", demo: "bg-night-3 text-ink-3", ok: "bg-[#e6f6ee] text-ok", warn: "bg-[#fdecec] text-warn", navy: "bg-navy text-white" }[tone];
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-bold leading-4 ${cls}`}>{children}</span>;
}
export function Stat({ label, value, unit, note }: { label: string; value: ReactNode; unit?: string; note?: ReactNode }) {
  return (
    <div className="card p-4">
      <p className="label">{label}</p>
      <p className="num mt-1 text-[26px] font-extrabold leading-9">{value}{unit && <span className="ml-0.5 text-[14px] font-bold text-ink-2">{unit}</span>}</p>
      {note && <p className="mt-1 text-[12px] leading-5 text-ink-3">{note}</p>}
    </div>
  );
}
export function Section({ title, right, children, sub, icon }: { title: string; right?: ReactNode; children: ReactNode; sub?: string; /** 제목 앞 그림(public/icons) */ icon?: string }) {
  return (
    <section className="mt-14">
      <div className="mb-4 flex items-end justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">{icon && <Icon name={icon} size={44} />}<div className="min-w-0"><h2 className="text-[20px] font-extrabold leading-8 tracking-[-0.03em]">{title}</h2>{sub && <p className="mt-0.5 text-[14px] text-ink-2">{sub}</p>}</div></div>
        {right}
      </div>
      {children}
    </section>
  );
}
/** GPT가 만든 3D 아이콘. 파일이 없으면 자리를 차지하지 않는다. */
/** 서울시 캐릭터 해치(공식 3D 포즈 원본 그대로, 색·비율·방향을 바꾸지 않는다) */
export function Hechi({ pose, h = 120, className = "" }: { pose: "wave" | "phone" | "run" | "heart" | "cheer" | "look" | "point" | "hello"; h?: number; className?: string }) {
  const [ok, setOk] = useState(true);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => { const el = ref.current; if (el && el.complete && el.naturalWidth === 0) queueMicrotask(() => setOk(false)); }, []);
  if (!ok) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={`/hechi/${pose}.webp`} alt="서울시 캐릭터 해치" className={`shrink-0 select-none ${className}`} style={{ height: h, width: "auto" }} onError={() => setOk(false)} draggable={false} />;
}

/** 지하철 호선 색(서울교통공사 노선색. 9호선은 밝은 지도 위에서 보이게 조금 어둡게) */
export const LINE_COLOR: Record<number, string> = { 1: "#0052a4", 2: "#00a84d", 3: "#ef7c1c", 4: "#00a5de", 5: "#996cac", 6: "#cd7c2f", 7: "#747f00", 8: "#e6186c", 9: "#a8975f" };

export function Icon({ name, size = 48, className = "" }: { name: string; size?: number; className?: string }) {
  const [ok, setOk] = useState(true);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => { const el = ref.current; if (el && el.complete && el.naturalWidth === 0) queueMicrotask(() => setOk(false)); }, []);
  if (!ok) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={`/icons/${name}.webp`} alt="" width={size} height={size} className={`shrink-0 select-none ${className}`} style={{ width: size, height: size }} onError={() => setOk(false)} draggable={false} />;
}

/** 규모를 신호 막대 5칸으로 보여 준다(level 1~5). 가장 큰 값 대비 */
export const sizeLevel = (v: number, max: number) => (max > 0 && v > 0 ? Math.max(1, Math.min(5, Math.ceil((v / max) * 5))) : 0);
export function SizeBars({ level, tone = "navy", h = 14 }: { level: number; tone?: "navy" | "white"; h?: number }) {
  const on = tone === "white" ? "#ffffff" : "#2468f2", off = tone === "white" ? "rgba(255,255,255,.32)" : "#d5dbe3";
  return (
    <svg width={h * 1.5} height={h} viewBox="0 0 21 14" role="img" aria-label={`규모 5단계 중 ${level}`} className="shrink-0">
      {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={i * 4.4} y={10 - i * 2.5} width="3.2" height={4 + i * 2.5} rx="1" fill={i < level ? on : off} />)}
    </svg>
  );
}
type Aud = { genderSkew: string; femalePct?: number; ageBands: string[]; ageLevels?: number[]; foreignLevel: string };
const AGES: [number, string][] = [[10, "10대"], [20, "20대"], [30, "30대"], [40, "40대"], [50, "50대"], [60, "60대 이상"]];
const FOREIGN: [string, string][] = [["낮음", "적음"], ["보통", "보통"], ["높음", "많음"]];
const ageNums = (bands: string[]) => [...new Set(bands.map((b) => Math.min(60, parseInt(b, 10))).filter((x) => !Number.isNaN(x)))].sort((a, b) => a - b);
/** 나이대를 한 마디로: 10~30대, 50대 이상, 20대 */
export function ageText(bands: string[]) {
  const n = ageNums(bands);
  if (!n.length) return "";
  const lo = n[0], hi = n[n.length - 1], run = n.every((x, i) => i === 0 || x - n[i - 1] === 10);
  if (!run) return n.map((x) => (x === 60 ? "60대 이상" : `${x}`)).join("·") + (hi === 60 ? "" : "대");
  if (hi === 60) return lo === 60 ? "60대 이상" : `${lo}대 이상`;
  return lo === hi ? `${lo}대` : `${lo}~${hi}대`;
}
const genderText = (skew: string, f?: number) => (f !== undefined ? (f >= 50 ? `여성 ${f}%` : `남성 ${100 - f}%`) : skew.includes("여성") ? "여성 많음" : skew.includes("남성") ? "남성 많음" : "남녀 비슷");
const foreignText = (level: string) => `외국인 ${FOREIGN.find(([k]) => k === level)?.[1] ?? level}`;
/** 관객층 칩 세 개: 성별 · 나이대 · 외국인. 글자로 바로 읽힌다 */
export function AudienceGlyph({ aud, tone = "navy" }: { aud: Aud; tone?: "navy" | "white" }) {
  const c = `inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-bold leading-4 ${tone === "white" ? "bg-white/18 text-white" : "bg-tint text-[#1b4fc4]"}`;
  return (
    <span className="inline-flex flex-wrap items-center gap-1" role="img" aria-label={`예상 관객: ${genderText(aud.genderSkew, aud.femalePct)}, ${ageText(aud.ageBands)}, ${foreignText(aud.foreignLevel)}`}>
      <span className={c}>{genderText(aud.genderSkew, aud.femalePct)}</span><span className={c}>{ageText(aud.ageBands)}</span><span className={c}>{foreignText(aud.foreignLevel)}</span>
    </span>
  );
}
/** 나이대별 관객 비중 꺾은선: 가로 10대~60대 이상, 세로 거의 없음~많음(등급, AI 추정) */
export function AgeLine({ levels, tone = "navy" }: { levels: number[]; tone?: "navy" | "white" }) {
  const w = tone === "white";
  const line = w ? "#ffffff" : "#2468f2", grid = w ? "rgba(255,255,255,.16)" : "#e5e8eb", txt = w ? "rgba(255,255,255,.7)" : "#6b7684", strong = w ? "#ffffff" : "#191f28";
  const X = (i: number) => 54 + i * 48, Y = (v: number) => 84 - v * 23;
  return (
    <svg viewBox="0 0 312 112" className="w-full max-w-[420px]" role="img" aria-label={`나이대별 관객: ${AGES.map(([, l], i) => `${l} ${["거의 없음", "적음", "보통", "많음"][levels[i]] ?? ""}`).join(", ")}`}>
      {[3, 2, 1].map((v) => <g key={v}><line x1="34" x2="304" y1={Y(v)} y2={Y(v)} stroke={grid} strokeWidth="1" /><text x="30" y={Y(v) + 3.5} textAnchor="end" fontSize="10" fontWeight="600" fill={txt}>{["", "적음", "보통", "많음"][v]}</text></g>)}
      <line x1="34" x2="304" y1={Y(0)} y2={Y(0)} stroke={grid} strokeWidth="1" />
      {levels.map((v, i) => v > 0 && <rect key={i} x={X(i) - 15} y={Y(v)} width="30" height={Y(0) - Y(v)} rx="5" fill={line} opacity={v === 3 ? 1 : w ? 0.38 : 0.28} />)}
      {AGES.map(([a, l], i) => <text key={a} x={X(i)} y="104" textAnchor="middle" fontSize="11" fontWeight={levels[i] === 3 ? 800 : 600} fill={levels[i] === 3 ? strong : txt}>{a === 60 ? "60대+" : l}</text>)}
    </svg>
  );
}
/** 관객층 크게: 성별 막대 · 나이대 칸 · 외국인 칸. 해당하는 칸만 칠한다 */
export function AudienceBig({ aud, tone = "navy", stack = false }: { aud: Aud; tone?: "navy" | "white"; /** 좁은 칸: 성별·외국인을 한 줄에, 나이대 그래프는 아래 한 줄 전체에 */ stack?: boolean }) {
  const w = tone === "white";
  const on = w ? "bg-white text-navy" : "bg-navy text-white", off = w ? "bg-white/12 text-white/55" : "bg-night-3 text-ink-3";
  const sub = `mb-1.5 text-[12px] font-semibold ${w ? "text-white/65" : "text-ink-3"}`;
  const cell = "flex h-9 items-center justify-center rounded-lg px-2.5 text-[13px] font-bold";
  const f = aud.femalePct ?? (aud.genderSkew.includes("여성") ? 68 : aud.genderSkew.includes("남성") ? 32 : 50);
  const pct = aud.femalePct !== undefined;
  const nums = ageNums(aud.ageBands);
  return (
    <div className={`grid items-start gap-4 ${stack ? "grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" : "sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1.9fr)_minmax(0,1fr)]"}`}>
      <div>
        <p className={sub}>성별 · <b className={w ? "text-white" : "text-ink"}>{pct ? (f > 55 ? "여성 많음" : f < 45 ? "남성 많음" : "비슷") : genderText(aud.genderSkew)}</b></p>
        {pct ? (   // 비율이 있으면 실제 비율 그대로 그린다
          <div className="flex h-9 flex-col justify-center gap-1.5" role="img" aria-label={`여성 ${f}%, 남성 ${100 - f}%`}>
            <div className={`num flex justify-between whitespace-nowrap text-[13px] font-bold ${w ? "text-white/60" : "text-ink-3"}`}>
              <span className={f >= 50 ? (w ? "text-white" : "text-navy") : ""}>여성 {f}%</span><span className={f <= 50 ? (w ? "text-white" : "text-navy") : ""}>남성 {100 - f}%</span>
            </div>
            <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
              <span className={f >= 50 ? (w ? "bg-white" : "bg-navy") : (w ? "bg-white/30" : "bg-[#c5cedb]")} style={{ width: `${f}%` }} /><span className={`flex-1 ${f <= 50 ? (w ? "bg-white" : "bg-navy") : (w ? "bg-white/30" : "bg-[#c5cedb]")}`} />
            </div>
          </div>
        ) : (
          <div className="flex h-9 gap-0.5 overflow-hidden whitespace-nowrap rounded-lg text-[12px] font-bold" role="img" aria-label={genderText(aud.genderSkew)}>
            <span className={`flex flex-1 items-center justify-center ${f >= 50 ? on : off}`}>여성</span>
            <span className={`flex flex-1 items-center justify-center ${f <= 50 ? on : off}`}>남성</span>
          </div>
        )}
      </div>
      <div className={stack ? "order-last col-span-2" : ""}>
        <p className={sub}>나이대 · <b className={w ? "text-white" : "text-ink"}>{ageText(aud.ageBands)}</b></p>
        {aud.ageLevels?.length === 6 ? <AgeLine levels={aud.ageLevels} tone={tone} /> : (
          <div className="grid grid-cols-6 gap-1" role="img" aria-label={`주 관객 ${ageText(aud.ageBands)}`}>
            {AGES.map(([a, l]) => <span key={a} className={`${cell} px-0 text-[12px] leading-4 ${nums.includes(a) ? on : off}`}>{a === 60 ? <span className="text-center">60대<br />이상</span> : l}</span>)}
          </div>
        )}
      </div>
      <div>
        <p className={sub}>외국인 · <b className={w ? "text-white" : "text-ink"}>{foreignText(aud.foreignLevel).slice(4)}</b></p>
        <div className="grid grid-cols-3 gap-1" role="img" aria-label={foreignText(aud.foreignLevel)}>
          {FOREIGN.map(([k, l]) => <span key={k} className={`${cell} ${k === aud.foreignLevel ? on : off}`}>{l}</span>)}
        </div>
      </div>
    </div>
  );
}
/** 당장 볼 필요가 없는 설명·출처는 접어 둔다 */
/** 해치의 친구들(소울프렌즈)은 동서남북을 지키는 사방신이다. 공연장에서 본 방향에 맞는 친구를 길 안내에 쓴다(공식 그림 그대로) */
export type Dir = "동" | "서" | "남" | "북";
const FRIEND: Record<Dir, { img: string; name: string }> = { 동: { img: "young", name: "청룡" }, 서: { img: "hou", name: "백호" }, 남: { img: "joo", name: "주작" }, 북: { img: "moo", name: "현무" } };
export function dirOf(from: { lat: number; lng: number }, to: { lat: number; lng: number }): Dir {
  const dx = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180), dy = to.lat - from.lat;
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "동" : "서") : dy >= 0 ? "북" : "남";
}
export const friendName = (d: Dir) => FRIEND[d].name;
export function DirFriend({ dir, h = 44, className = "" }: { dir: Dir; h?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/hechi/${FRIEND[dir].img}.webp`} alt={`${dir}쪽을 지키는 ${FRIEND[dir].name}(해치의 친구)`} title={`${dir}쪽 · ${FRIEND[dir].name}`} className={`shrink-0 select-none ${className}`} style={{ height: h, width: "auto" }} draggable={false} />;
}

/** 고른 공연 대신 다른 공연을 보여 줄 때 붙이는 안내 */
export function SwapNote({ from, to, what }: { from: { artist: string; venue: string; kind: string }; to: { artist: string; venue: string }; what: string }) {
  return (
    <p className="mt-2 rounded-2xl bg-pink-tint px-3.5 py-2.5 text-[13px] leading-5 text-pink-2">
      <b>{from.artist} · {from.venue}</b>{from.kind === "past" ? "은 지난 공연이라" : from.venue !== "KSPO DOME" ? "은 예보만 열려 있어" : "은 날짜가 지나"} {what}는 <b>{to.artist} · {to.venue}</b> 공연으로 보여 드립니다.
    </p>
  );
}

/** 이름표 + 값 + 작은 설명 칸을 나란히. 긴 문장 대신 키워드와 숫자만 보인다. 넷째 값이 true인 칸은 색과 크기로 강조한다 */
export function Facts({ items, tone = "light", className = "" }: { items: [string, ReactNode, string?, boolean?][]; tone?: "light" | "dark"; className?: string }) {
  const dark = tone === "dark";
  const sub = dark ? "text-white/60" : "text-ink-3";
  // 상자 대신 구분선과 글자 크기 차이로 나눈다. 핵심 한 가지만 색과 크기를 키운다
  return (
    <div className={`grid grid-cols-2 gap-x-5 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-0 ${className}`}>
      {items.map(([l, v, s, hi], i) => (
        <div key={l} className={`min-w-0 sm:pr-6 ${hi ? "col-span-2 sm:flex-[1.4_1_auto]" : "sm:flex-[1_1_auto]"} ${i > 0 ? `sm:border-l sm:pl-6 ${dark ? "sm:border-white/15" : "sm:border-line"}` : ""}`}>
          <p className={`text-[12px] font-semibold leading-5 ${sub}`}>{l}</p>
          <p className={`num sm:whitespace-nowrap ${hi ? `font-extrabold ${dark ? "text-[28px] leading-9 text-lamp" : "text-[24px] leading-8 text-navy"}` : `font-bold ${dark ? "text-[20px] leading-8" : "text-[17px] leading-7"}`}`}>{v}</p>
          {s && <p className={`num text-[12px] leading-5 ${sub}`}>{s}</p>}
        </div>
      ))}
    </div>
  );
}
/** 어두운 대표 카드 안의 한 칸: 라벨 · 값 · 보조 줄. 모든 칸의 글자 크기를 같게 둔다 */
export function HeroCell({ label, value, sub, accent = false, className = "" }: { label: ReactNode; value: ReactNode; sub?: ReactNode; accent?: boolean; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="text-[12px] font-semibold leading-5 text-white/60">{label}</p>
      <p className={`num whitespace-nowrap text-[20px] font-extrabold leading-8 sm:text-[22px] ${accent ? "text-lamp" : "text-white"}`}>{value}</p>
      {sub && <p className="num text-[12px] leading-5 text-white/60">{sub}</p>}
    </div>
  );
}
/** 몰리는 시간 칸: 예보 기준(앵콜 포함 예상 종료가 있으면 그것)을 앞에, 공식·추정 종료 기준을 뒤에. 같은 크기로 나란히 */
export function whenCells(ev: Ev, win: { startHour: number; officialStartHour?: number }): { label: string; value: string; sub: ReactNode }[] {
  const span = (h: number) => `${kHour(h)}~${kHour(h + 1).replace(/^(새벽|오전|낮|오후|저녁|밤) /, "")}`;
  const end = endMin(ev), enc = ev.encore && ev.encore.endMin > end ? ev.encore : null, off = ev.endAssumed ? "추정" : "공식";
  if (win.officialStartHour === undefined || !enc) return [{ label: `몰리는 시간 · ${off} 종료 기준`, value: span(win.startHour), sub: `${kClock(end)}에 끝나면` }, ...(enc ? [{ label: "앵콜까지 해도", value: span(win.startHour), sub: <>{kClock(enc.endMin)}쯤 끝나면<br /><b className="font-bold text-lamp">{encoreOdds(ev)}</b></> }] : [])];
  return [
    { label: "몰리는 시간 · 앵콜 포함 예상", value: span(win.startHour), sub: <>{kClock(enc.endMin)}쯤 끝나면<br /><b className="font-bold text-lamp">{encoreOdds(ev)}</b></> },
    { label: `${off} 종료대로 끝나면`, value: span(win.officialStartHour), sub: `${kClock(end)}에 끝나면` },
  ];
}
export function More({ label = "자세히 보기", tone = "light", children }: { label?: string; tone?: "light" | "dark"; children: ReactNode }) {
  return (
    <details className={`more mt-2 ${tone === "dark" ? "more-dark" : ""}`}>
      <summary>{label}</summary>
      <div className={`pb-1 text-[13px] leading-6 ${tone === "dark" ? "text-white/70" : "text-ink-2"}`}>{children}</div>
    </details>
  );
}
/** 시간대별 증가분 막대(한 시간씩 따로 센 값 다섯 개). 둘째 막대가 예보 구간 */
export function HourLine({ values, labels }: { values: number[]; labels: string[] }) {
  const hi = Math.max(...values, 1), lo = Math.min(...values, 0);
  const X = (i: number) => 34 + i * 63, Y = (v: number) => 24 + (1 - (v - lo) / (hi - lo)) * 70;
  return (
    <svg viewBox="0 0 320 126" className="mt-2 w-full" role="img" aria-label={values.map((v, i) => `${labels[i]} ${v >= 0 ? "+" : ""}${Math.round(v)}건`).join(", ")}>
      {values.map((v, i) => {
        const y0 = Y(0), y = Y(v), top = Math.min(y, y0), h = Math.max(2, Math.abs(y - y0));
        return (
          <g key={i}>
            <rect x={X(i) - 19} y={top} width="38" height={h} rx="5" fill={i === 1 ? "#2468f2" : "#c9d8f8"} />
            <text x={X(i)} y={v >= 0 ? top - 6 : top + h + 12} textAnchor="middle" fontSize={i === 1 ? 13 : 11} fontWeight={i === 1 ? 800 : 600} fill={i === 1 ? "#1b4fc4" : "#6b7684"}>{v > 0 ? "+" : ""}{Math.round(v).toLocaleString("ko-KR")}</text>
            <text x={X(i)} y="119" textAnchor="middle" fontSize="11" fontWeight={i === 1 ? 800 : 600} fill={i === 1 ? "#191f28" : "#6b7684"}>{labels[i]}</text>
          </g>
        );
      })}
      <line x1="10" x2="310" y1={Y(0)} y2={Y(0)} stroke="#b9c2cf" strokeWidth="1" />
    </svg>
  );
}

type SpreadDay = { date: string; name: string; w: number };
/** 가로로 겹치는 점은 세 줄로 번갈아 올린다 */
function stagger<T extends { x: number }>(pts: T[]): (T & { y: number })[] {
  const out: (T & { y: number })[] = [];
  let lastX = -99, row = 0;
  for (const p of pts) { row = p.x - lastX < 9 ? (row + 1) % 3 : 0; lastX = p.x; out.push({ ...p, y: 40 - row * 9 }); }
  return out;
}
/** 지난 행사일 하나하나를 점으로: 가로가 그날의 실제 증가분, 진할수록 이번 공연과 비슷한 가수. 색칠한 구간에 절반이 모여 있다 */
function LegendDot({ fill, stroke }: { fill: string; stroke: string }) {
  return <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: fill, boxShadow: `inset 0 0 0 1.5px ${stroke}` }} />;
}
export function Spread({ values, days, mean, band }: { values: number[]; days: SpreadDay[]; mean: number; band?: number[] }) {
  if (!values.length) return null;
  const lo = Math.min(0, ...values), hi = Math.max(...values, mean, 1);
  const X = (v: number) => 14 + ((v - lo) / (hi - lo || 1)) * 292;
  const order = values.map((v, i) => ({ v, d: days[i] })).sort((a, b) => a.v - b.v);
  const pts = stagger(order.map((p) => ({ ...p, x: X(p.v) })));
  const sign = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v).toLocaleString("ko-KR")}`;
  const same = days.some((d) => d.w >= 0.7), near = days.some((d) => d.w >= 0.35 && d.w < 0.7), far = days.some((d) => d.w < 0.35);
  return (
    <div>
    <svg viewBox="0 0 320 74" className="mt-2 w-full max-w-[520px]" role="img" aria-label={`지난 ${values.length}일의 실제 값: 가장 적은 날 ${sign(Math.min(...values))}건, 가장 많은 날 ${sign(Math.max(...values))}건, 예보 ${sign(mean)}건`}>
      {band && <rect x={X(band[0])} y="14" width={Math.max(2, X(band[1]) - X(band[0]))} height="34" rx="6" fill="#e9f1fe" />}
      <line x1="14" x2="306" y1="48" y2="48" stroke="#d5dbe3" strokeWidth="1" />
      {lo < 0 && <line x1={X(0)} x2={X(0)} y1="44" y2="52" stroke="#9aa4b2" strokeWidth="1" />}
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="4" fill={p.d.w >= 0.7 ? "#2468f2" : p.d.w >= 0.35 ? "#8fb2f7" : "var(--color-night-2)"} stroke={p.d.w >= 0.35 ? "#2468f2" : "#aab4c2"} strokeWidth="1.5">
          <title>{`${p.d.date.slice(0, 4)}.${p.d.date.slice(4, 6)}.${p.d.date.slice(6)} ${p.d.name} ${sign(p.v)}건`}</title>
        </circle>
      ))}
      <line x1={X(mean)} x2={X(mean)} y1="8" y2="52" stroke="#191f28" strokeWidth="1.5" />
      <text x={Math.min(270, Math.max(50, X(mean)))} y="7" textAnchor="middle" fontSize="10" fontWeight="800" fill="#191f28">이번 예보 {sign(mean)}건</text>
      <text x="14" y="66" fontSize="9" fontWeight="600" fill="#6b7684">{lo === 0 ? "0건" : `가장 적었던 날 ${sign(Math.min(...values))}`}</text>
      <text x="306" y="66" textAnchor="end" fontSize="9" fontWeight="600" fill="#6b7684">가장 많았던 날 {sign(Math.max(...values))}건</text>
    </svg>
    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-ink-3">
      <span className="text-ink-2">점 1개 = 지난 공연 하루 · 색 = 이번 공연과 닮은 정도</span>
      {same && <span className="flex items-center gap-1"><LegendDot fill="#2468f2" stroke="#2468f2" />많이 닮음</span>}
      {near && <span className="flex items-center gap-1"><LegendDot fill="#8fb2f7" stroke="#2468f2" />조금 닮음</span>}
      {far && <span className="flex items-center gap-1"><LegendDot fill="var(--color-night-2)" stroke="#aab4c2" />덜 닮음</span>}
      {band && <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-4 rounded-sm bg-tint" />절반이 든 범위</span>}
      <span className="flex items-center gap-1"><i className="inline-block h-3 w-[2px] bg-ink" />이번 예보</span>
    </p>
    </div>
  );
}
/** 예보가 어느 지난 공연에 기대는지 한 줄로 */
export function basisText(f: { method?: string; basis?: { days: number; sameArtistDays: number; groupCount: number; groups: { name: string; days: number }[] } | null }, artist: string, venue: string) {
  const b = f.basis;
  if (!b || !b.days) return "";
  if (f.method !== "similar") return `${venue} 지난 공연 ${b.days}일 평균`;
  const others = b.groups.filter((g) => g.name !== artist);
  const names = others.slice(0, 3).map((g) => g.name).join("·");
  if (b.sameArtistDays) return `${artist} 지난 공연 ${b.sameArtistDays}일${others.length ? ` + 관객층이 비슷한 ${names} 등 ${b.groupCount - 1}팀 ${b.days - b.sameArtistDays}일` : ""}`;
  return `관객층이 비슷한 순으로 ${names} 등 ${b.groupCount}팀 ${b.days}일`;
}
