"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";

/** 테마: 기본(밝은 화면) / 야경. 이 기기에만 기억한다 */
import { THEME_KEY as KEY } from "@/lib/theme";
import { LED } from "@/lib/logo-led";

const EVT = "p180:theme";
const read = () => (document.documentElement.dataset.theme === "night" ? "night" : "day");
const sub = (fn: () => void) => { window.addEventListener(EVT, fn); return () => window.removeEventListener(EVT, fn); };

export function ThemeToggle() {
  const theme = useSyncExternalStore(sub, read, () => "day");
  const night = theme === "night";
  const flip = () => {
    const next = night ? "day" : "night";
    if (next === "night") document.documentElement.dataset.theme = "night"; else delete document.documentElement.dataset.theme;
    try { localStorage.setItem(KEY, next); } catch { /* 저장이 막힌 브라우저: 이번 방문에만 적용 */ }
    window.dispatchEvent(new Event(EVT));
  };
  return (
    <button type="button" onClick={flip} aria-pressed={night} aria-label={night ? "기본 테마로 바꾸기" : "서울 야경 테마로 바꾸기"} title={night ? "기본 테마로" : "서울 야경 테마로"}
      className={`flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-bold ${night ? "bg-lamp text-deep" : "bg-deep text-white"}`}>
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
        {night
          ? <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="12" cy="12" r="4.2" fill="currentColor" stroke="none" /><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7" /></g>
          : <path fill="currentColor" d="M20.4 14.6A8.6 8.6 0 0 1 9.4 3.6a.7.7 0 0 0-.9-.9 9.9 9.9 0 1 0 12.8 12.8.7.7 0 0 0-.9-.9z" />}
      </svg>
      {night ? "기본" : "야경"}
    </button>
  );
}

/** 로고: 밝은 화면은 노선도 글자, 야경은 전광판 글자(점이 왼쪽에서 오른쪽으로 차례로 반짝인다) */
export function Logo() {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo/project180-line.svg" alt="프로젝트180" width={145} height={28} className="day-only h-7 w-auto" draggable={false} />
      <svg viewBox="0 0 68.5 13.2" role="img" aria-label="프로젝트180" className="night-only led-logo h-7 w-auto">
        <g transform="translate(2.25 1.8)" fill="#FFD23F">{LED.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="0.436" style={{ animationDelay: `${Math.round(x * 45 + y * 12)}ms` }} />)}</g>
      </svg>
    </>
  );
}

/** 건물 창문 불빛: 자리마다 정해진 값으로 켜고 끈다(그릴 때마다 같아야 한다) */
const lit = (i: number, j: number, k: number) => ((i * 7 + j * 13 + k * 29 + ((i * j) % 5)) % 10) < 4;
const BLD: [number, number, number][] = [[6, 30, 52], [40, 22, 84], [66, 36, 60], [150, 26, 96], [180, 40, 70], [226, 24, 110], [254, 34, 78], [292, 28, 58], [326, 40, 92], [372, 22, 66], [398, 34, 48], [600, 30, 64], [634, 24, 98], [662, 20, 72], [724, 28, 88], [756, 38, 56]];

/** 서울 밤 스카이라인: 63빌딩, 남산과 서울타워, 롯데월드타워, 한강 다리. 야경 테마에서만 보인다.
 *  제목이 놓이는 왼쪽은 비우고 오른쪽 위에만 둔다 */
export function NightSky() {
  return (
    <div aria-hidden className="night-only pointer-events-none absolute inset-x-0 top-0 -z-10 h-[230px] overflow-hidden [mask-image:linear-gradient(to_bottom,#000_55%,transparent)]">
      <svg viewBox="0 0 800 210" preserveAspectRatio="xMaxYMax slice" className="absolute bottom-0 right-0 h-full w-full opacity-55 sm:w-[62%] sm:opacity-90 sm:[mask-image:linear-gradient(to_right,transparent,#000_32%)]">
        {[[40, 22], [95, 48], [150, 14], [228, 36], [300, 18], [352, 52], [420, 26], [468, 8], [540, 34], [610, 16], [668, 44], [742, 24], [784, 10], [20, 70], [500, 60]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 4 === 0 ? 1.3 : 0.8} fill="#fff" className="star" style={{ animationDelay: `${(i * 0.7) % 4}s` }} />)}
        <g fill="#141b3c">
          <path d="M408 210c20-44 52-74 96-84 40 9 74 38 100 84z" />
          {BLD.map(([x, w, h], i) => <rect key={i} x={x} y={210 - h} width={w} height={h} />)}
          <path d="M108 210l5-128h24l5 128z" />
          <path d="M690 210l5-150 5-34 5 34 5 150z" />
          <rect x="502" y="58" width="3" height="70" /><rect x="496" y="84" width="15" height="9" rx="3" /><rect x="503" y="38" width="1" height="22" />
        </g>
        <g fill="#ffd23f">
          {BLD.flatMap(([x, w, h], i) => Array.from({ length: Math.floor(h / 9) }, (_, r) => Array.from({ length: Math.floor(w / 7) }, (_, c) => lit(i, r, c) && <rect key={`${i}-${r}-${c}`} x={x + 3 + c * 7} y={210 - h + 5 + r * 9} width="2.6" height="3.4" opacity={0.55 + ((r + c) % 3) * 0.15} className={(i + r * 3 + c) % 4 === 0 ? "tw" : undefined} style={(i + r * 3 + c) % 4 === 0 ? { animationDelay: `${((i * 37 + r * 53 + c * 71) % 60) / 10}s`, animationDuration: `${4 + ((i + r + c) % 4)}s` } : undefined} />)))}
          {Array.from({ length: 13 }, (_, r) => <rect key={r} x={116 + (r % 2) * 6} y={90 + r * 9} width="8" height="2" opacity=".6" />)}
          {Array.from({ length: 15 }, (_, r) => <rect key={r} x="699" y={64 + r * 9} width="2" height="4" opacity=".7" />)}
        </g>
        <rect x="496" y="84" width="15" height="9" rx="3" fill="#ef5ba1" /><circle cx="503.5" cy="88" r="16" fill="#ef5ba1" className="pulse" />
        <circle cx="700" cy="26" r="2" fill="#ff6b6b" className="beacon" /><circle cx="503.5" cy="38" r="1.6" fill="#ff6b6b" className="beacon" style={{ animationDelay: "1.1s" }} />
        <g fill="none" stroke="#1d2752" strokeWidth="3"><path d="M0 204h800" /><path d="M430 204q30-26 60 0q30-26 60 0q30-26 60 0" strokeWidth="2" /></g>
        {[445, 460, 475, 505, 520, 535, 565, 580, 595].map((x) => <circle key={x} cx={x} cy="197" r="1.3" fill="#ffd23f" />)}
      </svg>
    </div>
  );
}

/** 화면 아래에 깔리는 밤 도시: 창문 불빛(노랑·청록·분홍)이 제각각 숨 쉬듯 밝아졌다 어두워진다. 야경 테마에서만 그린다 */
export function NightCity() {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useSyncExternalStore(sub, read, () => "day");
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d");
    if (theme !== "night" || !cv || !ctx) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const COL = { a: "255,210,63", c: "0,229,255", p: "255,45,120" };
    type B = { x: number; w: number; h: number; wins: [number, number, keyof typeof COL, number, number][] };
    let bl: B[] = [], sp: { x: number; y: number; r: number; p: number; s: number }[] = [], raf = 0, last = 0;
    const build = () => {
      cv.width = innerWidth; cv.height = innerHeight; bl = [];
      let x = -20;
      while (x < cv.width + 40) {
        const w = 22 + Math.random() * 56, h = cv.height * (0.07 + Math.random() * 0.2), wins: B["wins"] = [];
        for (let wy = cv.height - h + 12; wy < cv.height - 8; wy += 15) for (let wx = x + 5; wx < x + w - 6; wx += 11)
          if (Math.random() < 0.3) wins.push([wx, wy, Math.random() < 0.16 ? "p" : Math.random() < 0.3 ? "c" : "a", Math.random() * 6.28, 0.5 + Math.random()]);
        bl.push({ x, w, h, wins }); x += w + 4 + Math.random() * 14;
      }
      sp = Array.from({ length: 40 }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height * 0.5, r: 0.4 + Math.random() * 1.1, p: Math.random() * 6.28, s: 0.4 + Math.random() }));
    };
    const draw = (t: number) => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (const s of sp) { ctx.fillStyle = `rgba(180,200,255,${0.1 + 0.22 * Math.abs(Math.sin((t / 1800) * s.s + s.p))})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); }
      for (const b of bl) {
        ctx.fillStyle = "rgba(10,13,32,.96)"; ctx.fillRect(b.x, cv.height - b.h, b.w, b.h);
        for (const [wx, wy, c, ph, v] of b.wins) { ctx.fillStyle = `rgba(${COL[c]},${0.16 + 0.42 * Math.abs(Math.sin((t / 2200) * v + ph))})`; ctx.fillRect(wx, wy, 5, 7); }
      }
    };
    const loop = (t: number) => { if (t - last > 60) { last = t; draw(t); } raf = requestAnimationFrame(loop); };
    const onResize = () => { build(); draw(performance.now()); };
    build(); draw(0);
    if (!still) raf = requestAnimationFrame(loop);
    addEventListener("resize", onResize);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", onResize); };
  }, [theme]);
  return (
    <>
      <canvas ref={ref} aria-hidden className="night-only pointer-events-none fixed inset-0 -z-20 h-full w-full" />
      <div aria-hidden className="night-only night-vignette pointer-events-none fixed inset-0 -z-10" />
    </>
  );
}
