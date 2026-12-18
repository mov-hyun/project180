"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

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
      <span className="flex items-end gap-[3px]">{[1, 2, 3].map((i) => <i key={i} className="w-[7px] rounded-sm" style={{ height: 8 + i * 5, background: i <= n ? "#2468f2" : "#e5e8eb" }} />)}</span>
      {word && <span className="text-[14px] font-extrabold" style={{ color: level === "하" ? "#8b95a1" : "#2468f2" }}>{LEVEL_WORD[level]}</span>}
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
      <p className="num mt-1 text-[26px] font-black leading-9">{value}{unit && <span className="ml-0.5 text-[14px] font-bold text-ink-2">{unit}</span>}</p>
      {note && <p className="mt-1 text-[12px] leading-5 text-ink-3">{note}</p>}
    </div>
  );
}
export function Section({ title, right, children, sub }: { title: string; right?: ReactNode; children: ReactNode; sub?: string }) {
  return (
    <section className="mt-14">
      <div className="mb-4 flex items-end justify-between gap-2">
        <div><h2 className="text-[20px] font-extrabold leading-8 tracking-[-0.03em]">{title}</h2>{sub && <p className="mt-0.5 text-[14px] text-ink-2">{sub}</p>}</div>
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
