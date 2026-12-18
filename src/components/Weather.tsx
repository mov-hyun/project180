"use client";
import { useEffect, useState } from "react";
import type { Ev } from "@/lib/types";
import { endMin } from "@/lib/calc";

type Wx = { sky: number; pty: number; tmp: number; pop: number; pcp?: string };
type WeatherFile = { base: string; source: string; venues: Record<string, Record<string, Wx>> };

let cached: Promise<WeatherFile | null> | null = null;
const load = () => (cached ??= fetch("/api/weather").then((r) => (r.ok ? r.json() : Promise.reject())).catch(() => fetch("/data/weather.json").then((r) => r.json())).catch(() => null));

type Kind = "clear" | "partly" | "cloudy" | "rain" | "shower" | "sleet" | "snow";
const LABEL: Record<Kind, string> = { clear: "맑음", partly: "구름 많음", cloudy: "흐림", rain: "비", shower: "소나기", sleet: "비 또는 눈", snow: "눈" };
const kindOf = (w: Wx): Kind => (w.pty === 1 ? "rain" : w.pty === 2 ? "sleet" : w.pty === 3 ? "snow" : w.pty === 4 ? "shower" : w.sky >= 4 ? "cloudy" : w.sky >= 3 ? "partly" : "clear");

/** 날씨 아이콘. 밤에는 해 대신 달을 그린다 */
export function WeatherIcon({ kind, night, size = 28 }: { kind: Kind; night?: boolean; size?: number }) {
  const cloud = <path d="M9.5 21.5h11a4.5 4.5 0 0 0 .6-8.96A6 6 0 0 0 9.6 13.1 4.25 4.25 0 0 0 9.5 21.5Z" fill="#a3adba" />;
  const orb = night ? <path d="M19.5 4.5a7 7 0 1 0 8 9.2 6 6 0 0 1-8-9.2Z" fill="#f5c84b" /> : <circle cx="21" cy="10" r="5.5" fill="#f5b53d" />;
  const drop = (x: number) => <path key={x} d={`M${x} 24.5l-1.6 4`} stroke="#2468f2" strokeWidth="2.2" strokeLinecap="round" />;
  const flake = (x: number) => <circle key={x} cx={x} cy="27" r="1.6" fill="#7fb0ff" />;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      {kind === "clear" && (night ? <path d="M17 5a10.5 10.5 0 1 0 10.5 13.5A8.5 8.5 0 0 1 17 5Z" fill="#f5c84b" /> : <circle cx="16" cy="16" r="7.5" fill="#f5b53d" />)}
      {kind === "partly" && <>{orb}{cloud}</>}
      {kind !== "clear" && kind !== "partly" && cloud}
      {(kind === "rain" || kind === "shower") && [11, 16, 21].map(drop)}
      {kind === "snow" && [11, 16, 21].map(flake)}
      {kind === "sleet" && <>{drop(11)}{flake(16)}{drop(21)}</>}
    </svg>
  );
}

/** 입체 날씨 아이콘(public/weather). 그림을 못 불러오면 선 아이콘으로 바꾼다 */
function Icon3D({ kind, night, size }: { kind: Kind; night: boolean; size: number }) {
  const [ok, setOk] = useState(true);
  const name = kind === "clear" ? (night ? "clear-night" : "clear-day") : kind === "partly" ? (night ? "partly-night" : "partly-day") : kind === "shower" ? "rain" : kind;
  if (!ok) return <WeatherIcon kind={kind} night={night} size={size} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/weather/${name}.webp`} alt="" width={size} height={size} className="shrink-0 select-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.35)]" style={{ width: size, height: size }} onError={() => setOk(false)} draggable={false} />;
}

/** 공연이 끝날 무렵의 공연장 날씨(기상청 단기예보, 사흘 뒤까지). hero: 큰 아이콘과 작은 글씨 / chip: 한 줄 */
export default function Weather({ ev, variant = "chip", tone = "light", className = "", fallback = null }: { /** 날씨 예보가 없을 때(사흘보다 먼 공연) 그 자리에 놓을 것 */ fallback?: React.ReactNode; ev: Ev; variant?: "hero" | "chip"; tone?: "light" | "dark"; className?: string;  }) {
  const [data, setData] = useState<WeatherFile | null | undefined>(undefined);
  useEffect(() => { let on = true; load().then((d) => { if (on) setData(d); }); return () => { on = false; }; }, []);
  if (data === undefined && ev.kind === "upcoming") return null;
  if (ev.kind !== "upcoming" || !data) return variant === "hero" ? <>{fallback}</> : null;
  const end = endMin(ev);
  const day = new Date(`${ev.date}T00:00:00+09:00`);
  const d = new Date(day.getTime() + Math.floor(end / 1440) * 86400e3 + 9 * 3600e3);
  const hour = Math.floor((end % 1440) / 60);
  const key = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}${String(hour).padStart(2, "0")}`;
  const w = data.venues[ev.venue]?.[key];
  if (!w) return variant === "hero" ? <>{fallback}</> : null;
  const kind = kindOf(w);
  const night = hour >= 18 || hour < 6;
  const b = data.base;
  const title = `기상청 단기예보 · ${Number(b.slice(4, 6))}월 ${Number(b.slice(6, 8))}일 ${Number(b.slice(8, 10))}시 발표`;
  if (variant === "hero") return (
    <div className={`min-w-0 text-white ${className}`} title={title}>
      <p className="text-[12px] font-semibold leading-5 text-white/60">끝날 무렵 날씨</p>
      <p className="num flex h-8 items-center gap-2 whitespace-nowrap text-[20px] font-extrabold sm:text-[22px]"><span className="-my-2 shrink-0"><Icon3D kind={kind} night={night} size={44} /></span>{LABEL[kind]} {w.tmp}°</p>
      <p className="num text-[12px] leading-5 text-white/60">비 올 확률 {w.pop}%</p>
    </div>
  );
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] ${tone === "light" ? "bg-night-3 text-ink-2" : "bg-white/10 text-white/85"} ${className}`} title={title}>
      <Icon3D kind={kind} night={night} size={22} />
      <b className={`num ${tone === "light" ? "text-ink" : "text-white"}`}>{LABEL[kind]} {w.tmp}°</b><span className="num">비 {w.pop}%</span>
    </span>
  );
}
