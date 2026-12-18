"use client";
import Weather from "./Weather";
import { ShopStrategy, ShiftPlan, ClosingLog } from "./ShopStrategy";
import { BASE, afterFee, economics } from "@/lib/strategy";
import { venueOf, district, demoId } from "@/lib/venue";
import { defaultEvent } from "@/lib/event";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { Audience, Ev, Forecast, Prep, Routes, Shop } from "@/lib/types";
import { dday, fmtMin, endMin, fmtMult, kClock, kDate, kHour, mult, toMin } from "@/lib/calc";
import { aggregate } from "@/lib/agg";
import { actions, useMounted, useStore } from "@/lib/store";
import DemoSteps from "./DemoSteps";
import PosterStrip from "./PosterStrip";
import { Spread, basisText, Hechi, Icon, Section, Tag, HeroCell, whenCells, SizeBars, sizeLevel, More, HourLine, AudienceGlyph, AudienceBig } from "./ui";

const UNTIL: [string, string][] = [["23:00", "밤 11시"], ["23:30", "밤 11시 반"], ["24:00", "밤 12시"], ["24:30", "밤 12시 반"], ["25:00", "새벽 1시"]];
const MIN: [number, string][] = [[0, "인원 상관없이"], [4, "4명"], [8, "8명"], [15, "15명"], [30, "30명"]];
const QTY: [number, string][] = [[0, "안 해요"], [20, "20개"], [30, "30개"], [40, "40개"], [50, "50개"]];
const PRICE = ["5천 원대", "8천 원대", "1만 원대", "1만 5천 원대", "2만 원대", "3만 원 이상"];
const untilLabel = (t?: string) => UNTIL.find(([k]) => k === t)?.[1] ?? (t ? kClock(Number(t.split(":")[0]) * 60 + Number(t.split(":")[1])) : "");
const hoursOf = (f: Forecast) => `${kHour(f.window.startHour)}~${kHour(f.window.endHour).replace(/^(새벽|오전|낮|오후|저녁|밤) /, "")}`;
const n = (x: number) => Math.round(x).toLocaleString();

/** 올린 사진을 가운데 정사각형 480px JPEG로 줄인다(휴대폰 원본은 수 MB라 그대로 저장하지 않는다) */
async function shrink(file: File): Promise<string | undefined> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement("canvas");
    c.width = c.height = 480;
    c.getContext("2d")!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 480, 480);
    return c.toDataURL("image/jpeg", 0.72);
  } catch { return undefined; } finally { URL.revokeObjectURL(url); }
}

export default function MerchantView({ events, forecasts, audience, prep, shops, routes, posters = {} }: { posters?: Record<string, { url: string; page: string; from: string }>; events: Ev[]; forecasts: Forecast[]; audience: Audience[]; prep: Prep[]; shops: Shop[]; routes: Routes }) {
  const st = useStore();
  const mounted = useMounted();
  const now = useMemo(() => (mounted ? new Date() : null), [mounted]);
  const fById = useMemo(() => new Map(forecasts.map((f) => [f.eventId, f])), [forecasts]);

  const routeOf = (id: string) => routes.sets[routes.byEvent[id]];
  // 예보에 오르는 동네 전체(공연장 두 곳의 상위 5곳) + 관객이 지나가는 길목 동네
  const dongs = useMemo(() => {
    const m = new Map<string, { code: string; name: string; gu: string; dates: Set<string>; nights: number; pass?: boolean }>();
    const left = events.filter((e) => !now || dday(e.date, now) >= 0);
    for (const e of left.length ? left : events) { for (const p of fById.get(e.id)?.predicted ?? []) { const d = m.get(p.dong) ?? { code: p.dong, name: p.name, gu: p.gu, dates: new Set<string>(), nights: 0 }; d.dates.add(e.date); d.nights = d.dates.size; m.set(p.dong, d); } }
    for (const e of left.length ? left : events) { for (const x of routes.sets[routes.byEvent[e.id]]?.along ?? []) { const d = m.get(x.dong) ?? { code: x.dong, name: x.name, gu: x.gu, dates: new Set<string>(), nights: 0, pass: true }; if (d.pass) { d.dates.add(e.date); d.nights = d.dates.size; } m.set(x.dong, d); } }
    for (const s of shops) if (!m.has(s.dong)) m.set(s.dong,{code:s.dong,name:s.dongName,gu:district(s.dong),dates:new Set(),nights:0,pass:!!s.via});
    return [...m.values()].sort((a, b) => a.gu.localeCompare(b.gu, "ko") || a.name.localeCompare(b.name, "ko"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, fById, now, shops]);
  const pilotDongs = useMemo(() => new Set(shops.map((s) => s.dong)), [shops]);
  const requested = events.find(e=>e.id===st.eventId);
  const preferred = requested ?? defaultEvent(events,now);
  const local = shops.filter(s=>venueOf(s)===preferred.venue);
  const preferredShop = local.find(s=>s.id===st.shopId) ?? local.find(s=>s.id===demoId(preferred.venue));
  const savedArea = dongs.find(d=>d.code===(local.find(s=>s.id===st.shopId)?.dong??st.dong));
  const relevant = savedArea && (!requested || local.some(s=>s.dong===savedArea.code) ||
    fById.get(requested.id)?.predicted.some(p=>p.dong===savedArea.code) || routeOf(requested.id)?.along.some(x=>x.dong===savedArea.code));
  const dong = (relevant ? savedArea : undefined) ?? dongs.find(d=>d.code===preferredShop?.dong) ?? dongs[0];
  // 동네 고르기: 구 → 동 두 단계. 구만 바꿔 둘러볼 때는 guPick, 동을 누르면 그 동의 구로 돌아간다
  const [guPick, setGuPick] = useState<string>();
  const [pickDong, setPickDong] = useState(false);
  const gus = useMemo(() => [...new Set(dongs.map((d) => d.gu))], [dongs]);
  const gu = guPick ?? dong.gu;

  // 우리 동네 공연 달력: 이 동네가 상위 5곳에 드는 밤
  const nights = useMemo(() => events
    .filter((e) => !now || dday(e.date, now) >= 0)
    .map((e) => ({ ev: e, f: fById.get(e.id)!, score: fById.get(e.id)?.predicted.find((p) => p.dong === dong.code), along: routeOf(e.id)?.along.find((x) => x.dong === dong.code) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    .filter((x) => x.score || x.along || shops.some(s=>s.dong===dong.code && venueOf(s)===x.ev.venue)), [events, fById, dong.code, now, shops]);
  const byVenue = useMemo(() => {
    const m = new Map<string, { venue: string; usual: number; value: number; m: number | null; count: number }>();
    for (const x of nights) { if (!x.score) continue; const v = m.get(x.ev.venue) ?? { venue: x.ev.venue, usual: 0, value: 0, m: null, count: 0 }; v.usual += x.score!.usual ?? 0; v.value += x.score!.value; v.count++; m.set(x.ev.venue, v); }
    return [...m.values()].map((v) => { const usual = v.usual / v.count, value = v.value / v.count; return { ...v, usual, value, m: mult(usual, value) }; });
  }, [nights]);
  // 공연별 규모(우리 동네로 오거나 지나가는 예상 이동)와 주 관객층
  const sizeOf = (x: (typeof nights)[number]) => x.score?.value ?? x.along?.pass ?? 0;
  const maxSize = Math.max(...nights.map(sizeOf), 1);
  const audOf = (id: string) => audience.find((q) => q.eventId === id)?.inferred;
  const cur = nights.find((x) => x.ev.id === preferred.id) ?? nights.find((x) => now && dday(x.ev.date, now) >= 3) ?? nights[0];

  const isPilot = pilotDongs.has(dong.code);
  const pool = shops.filter(s => s.dong===dong.code && venueOf(s)===cur?.ev.venue);
  const shop = pool.find((s) => s.id === st.shopId) ?? pool.find(s=>s.id===demoId(cur.ev.venue)) ?? pool.find((s) => !s.seed.registered) ?? pool[0];
  const [model,setModel] = useState(BASE);
  const [manual,setManual] = useState(false);
  const [untilPick, setUntil] = useState<string>();
  const [lastOrderLead,setLastOrderLead]=useState(15);
  const [minP, setMinP] = useState(4);
  const [qty, setQty] = useState(30);
  const [menu, setMenu] = useState("");
  const [ticket, setTicket] = useState("");
  const [main, setMain] = useState("");
  const [price, setPrice] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState(false);

  // 고른 공연이 가로 목록 안에서 보이게 옆으로만 민다(화면 세로 위치는 건드리지 않는다)
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = strip.current, el = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && el) box.scrollLeft = el.offsetLeft - 16;
  }, [cur?.ev.id, dong.code]);

  if (!cur) return <p className="card p-5">이 동네로 관객이 향하는 공연이 아직 없습니다.</p>;
  const { ev, f, score, along } = cur;
  const way = routeOf(ev.id)?.dongs[dong.code];
  const a = audience.find((x) => x.eventId === ev.id);
  const kit = shop && prep.find((p) => p.eventId === ev.id && p.dong === shop.dong);
  const saved = st.regs.find(x=>x.eventId===ev.id && x.shopId===shop?.id);
  const agg = aggregate(ev, shops.filter(s=>venueOf(s)===ev.venue), st, now ?? new Date(ev.date));
  const row = shop ? agg.rows.find((r) => r.shop.id === shop.id) : undefined;
  const showForm = !!row && (!row.registered || editing);
  const origin = mounted ? window.location.origin : "";
  const mm = score ? mult(score.usual, score.value) : null;
  const usual = score?.usual ?? 0, total = usual + (score?.value ?? 0);
  const alertOn = (st.alertDongs ?? []).includes(dong.code);
  const maxSlot = Math.max(...(row?.slots.map((s) => s.n) ?? [1]), 1);
  // 언제 오나: 공식대로 끝날 때와 앵콜까지 할 때. 예보 구간은 끝난 시각 다음 정시부터 한 시간이다
  const encLate = ev.encore && ev.encore.endMin > endMin(ev) ? ev.encore : null;
  // 가게에 닿는 시각(끝나고 15분 뒤 출발 + 이동)과, 거기서 45분은 앉을 수 있는 마감
  const go = shop ? 15 + (shop.via?.travelMin ?? shop.walkMinFromVenue) : way ? 15 + way.min : null;
  const arrive0 = go === null ? null : endMin(ev) + go, arrive1 = go === null || !encLate ? null : encLate.endMin + go;
  const recFor = arrive1 ?? arrive0;
  const meal = shop?.stayOptions.find(x=>x.type==="식사")?.minutes ?? 45;
  const options = UNTIL.filter(([t])=>!shop || toMin(t)>=Math.max(toMin(shop.closesAt),saved?.lockedAt?toMin(saved.extendedUntil):0));
  const recUntil = recFor===null ? undefined : options.find(([t])=>toMin(t)>=recFor+meal)?.[0] ?? options[options.length-1]?.[0];
  const until = untilPick ?? (shop?.id===st.guide?.shopId && ev.id===st.guide?.eventId && options.some(([t])=>t==="24:00") ? "24:00" : undefined) ?? recUntil ?? shop?.closesAt ?? "23:30";
  const timeLeft = recFor === null ? 0 : toMin(until)-recFor;
  const canPrepare = timeLeft >= lastOrderLead && (timeLeft >= meal || (timeLeft >= 10 && qty > 0));
  const chosen = st.sels.find(s=>s.eventId===ev.id && s.shopId===shop?.id);
  const earlier = [...st.regs].reverse().find(r=>r.shopId===shop?.id && r.eventId!==ev.id);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!shop || !economics(model,minP) || !canPrepare) return;
    actions.set({eventId:ev.id, shopId:shop.id, dong:dong.code});
    actions.register({ model, manual:manual && minP>0, lastOrderLead, eventId: ev.id, shopId: shop.id, extendedUntil: until, takeoutQty: qty, specialMenu: menu.trim().slice(0, 30), price: price || shop.mainMenu?.price || "", mainMenu: main.trim().slice(0, 20) || shop.mainMenu?.name, foreignMenu: false, minPeople: minP, ticketSet: ticket.trim().slice(0, 24), photo });
    setEditing(false);
    requestAnimationFrame(() => document.getElementById("done")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  const resetForm = () => { setModel(BASE); setManual(false); setLastOrderLead(15); setUntil(undefined); setMinP(4); setQty(30); setMenu(""); setTicket(""); setMain(""); setPrice(""); setPhoto(undefined); setEditing(false); };
  const pickNight = (id: string) => { actions.set({ eventId: id }); resetForm(); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <div className="mx-auto max-w-xl lg:grid lg:max-w-none lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-x-10">
      {/* PC에서는 왼쪽 칸 */}
      <div className="min-w-0">
      {st.eventId && st.eventId!==ev.id && <p className="notice">준비 가능한 {ev.artist} {ev.date} 회차를 표시합니다.</p>}
      <button type="button" aria-expanded={pickDong} onClick={() => setPickDong((v) => !v)} className="flex min-h-[52px] w-full items-center gap-2 rounded-2xl bg-night-3 px-4 text-left">
        <span className="text-[13px] font-semibold text-ink-3">우리 동네</span>
        <b className="text-[16px] font-extrabold">{dong.gu} {dong.name}</b>
        <span className="num hidden text-[12px] text-ink-3 sm:inline">{dong.pass ? "관객이 지나가는 밤" : "공연 있는 밤"} {dong.nights}일</span>
        <span className="ml-auto shrink-0 text-[13px] font-bold text-navy">{pickDong ? "닫기" : `바꾸기 · ${gus.length}개 구`}</span>
      </button>
      {pickDong && <div className="mt-2">
        <p className="label">구를 고르고 동을 누르세요</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="자치구">
          {gus.map((g) => <button key={g} type="button" aria-pressed={g === gu} className="chip min-h-[40px] px-3.5 text-[13px]" onClick={() => setGuPick(g)}>{g}</button>)}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5 rounded-2xl bg-night-3 p-2.5" role="group" aria-label={`${gu} 동네`}>
          {dongs.filter((d) => d.gu === gu).map((d) => (
            <button key={d.code} type="button" aria-pressed={d.code === dong.code} onClick={() => { actions.set({ dong: d.code, shopId: undefined, eventId: undefined }); setGuPick(undefined); setPickDong(false); resetForm(); }}
              className="flex min-h-[44px] items-center gap-1.5 rounded-full bg-night-2 px-3.5 text-[14px] font-bold text-ink aria-pressed:bg-navy aria-pressed:text-white">
              <i className={`inline-block h-2 w-2 rounded-full ${d.pass ? "border border-current" : "bg-current"}`} aria-hidden />{d.name}
            </button>
          ))}
        </div>
        <p className="mt-1.5 flex flex-wrap gap-x-3 text-[12px] text-ink-3"><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-ink-3" aria-hidden />관객이 향하는 동네</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full border border-ink-3" aria-hidden />지나가는 길목</span><span className="text-ink-2">{dong.name}: {dong.pass ? "관객이 지나가는 밤" : "공연 있는 밤"} {dong.nights}일</span></p>
      </div>}
      <details className="fold mt-3" key={ev.id}><summary>{ev.artist} · {ev.date.slice(5).replace("-","/")} {ev.start} · 공연 변경</summary>
        <PosterStrip className="" posters={posters} events={nights.map((x) => x.ev)} current={ev} now={now} onPick={(id) => { actions.set({ eventId: id }); resetForm(); }}
          size={Object.fromEntries(nights.map((x) => [x.ev.id, sizeOf(x)]))} hint={`${dong.name}${dong.pass ? "을 관객이 지나가는" : "으로 관객이 향하는"} 밤 ${nights.length}번 · +건수는 ${dong.name} 예상 이동`} />
      </details>
      {isPilot && shop && (
        <label className="mt-3 block">
          <span className="label">우리 가게 <span className="font-medium text-ink-3">· 시연용 가상 상점</span></span>
          <select className="field mt-1.5" value={shop.id} onChange={(e) => { actions.set({ shopId: e.target.value }); resetForm(); }}>
            {pool.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.category}{agg.rows.find((r) => r.shop.id === x.id)?.registered ? " (등록됨)" : ""}</option>)}
          </select>
        </label>
      )}

      {shop && recFor!==null && <div className="rounded-[22px] mt-4 p-4 bg-deep text-white">
        <div className="flex justify-between gap-2"><b>{ev.venue} · {dong.name}</b><span>{score ? (mm ? "이동 "+fmtMult(mm) : "이동 +"+n(score.value)+"건"):"귀갓길"}</span></div>
        <div className="mt-3 arrival-strip">
          {[[encLate?"앵콜 예상":"종료 예정",fmtMin(encLate?.endMin ?? endMin(ev))],["가게 도착 예상",fmtMin(recFor)],["평소 마감",fmtMin(toMin(shop.closesAt))]].map(([k,v])=><div key={k}><p className="text-xs text-white/80">{k}</p><b className="num text-xl">{v}</b></div>)}
        </div>
        <p className="mt-3 text-xs text-white/80">{hoursOf(f)} 유입 후보 · 평소 대비 이동 추정</p>
      </div>}
      <details className="fold mt-3" open={!shop}>
        <summary>사흘 전 예보 문자와 준비 팁</summary>
      <section className="rise relative mt-4 rounded-[28px] bg-deep p-6 text-white sm:p-8">
        <Hechi pose="phone" h={104} className="absolute right-3 top-[52px] sm:hidden" />
        <Hechi pose="phone" h={150} className="absolute right-8 top-8 hidden sm:block" />
        <p className="flex items-center gap-2 text-[14px] font-bold text-white"><Icon name="message" size={28} />공연 사흘 전, 이런 문자를 받습니다</p>
        <p className="mt-4 text-[15px] font-bold text-white/80">{shop ? shop.name : dong.name} 사장님,</p>
        <h1 className="mt-1 text-[26px] font-extrabold leading-[1.2] tracking-tight sm:text-[30px]">{kDate(ev.date, ev.weekday)}<br /><span className="lampmark">{hoursOf(f)}</span></h1>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] font-semibold text-white/70">{ev.artist} · {ev.venue} · {f.window.officialStartHour !== undefined && encLate ? `앵콜 포함 예상 종료 ${kClock(encLate.endMin)}쯤 기준` : `${ev.endAssumed ? "추정" : "공식"} 종료 ${kClock(endMin(ev))} 기준`}</p>
        <div className="mt-4 grid grid-cols-2 gap-x-6 border-t border-white/12 pt-4 sm:gap-x-10">
          {whenCells(ev, f.window).slice(1).map((c) => <HeroCell key={c.label} {...c} />)}
          <Weather ev={ev} variant="hero" fallback={way ? <HeroCell label="공연장에서" value={way.mode === "walk" ? `걸어서 ${way.min}분` : `지하철 ${way.min}분`} sub={way.mode === "walk" ? undefined : `${way.station}역`} /> : null} />
        </div>
        {score ? (
          <>
        <p className="mt-4 text-[18px] font-extrabold leading-8">{dong.name} 도착이 {mm ? <>평소의 <span className="lampmark">{fmtMult(mm)}</span></> : <>평소보다 <span className="lampmark">+{n(score!.value)}건</span></>}</p>
        <div className="mt-3 rounded-2xl bg-white/8 p-4">
          {[["평소 이 시간", usual, "#c4cad3"], ["공연일", total, "#2468f2"]].map(([label, val, color]) => (
            <div key={label as string} className="mb-2.5 flex items-center gap-3 last:mb-0">
              <span className="w-[86px] shrink-0 text-[13px] font-semibold text-white/70">{label}</span>
              <span className="h-3.5 flex-1 overflow-hidden rounded-full bg-white/10"><i className="block h-full rounded-full" style={{ width: `${Math.max(3, ((val as number) / Math.max(total, 1)) * 100)}%`, background: color as string }} /></span>
              <span className="num w-[62px] text-right text-[15px] font-extrabold">{n(val as number)}건</span>
            </div>
          ))}
          <p className="mt-2 text-[12px] leading-5 text-white/65">공연장 동네에서 출발해 {dong.name}에 도착한 이동 건수 · 서울시·KT 통신 데이터</p>
        </div>
          </>
        ) : along && (
          <>
            <p className="mt-3 text-[18px] font-extrabold leading-8">{dong.name} 역을 지나가는 관객 <span className="lampmark">+{n(along.pass)}건</span></p>
            <div className="mt-3 rounded-2xl bg-white/8 p-4 text-[14px] leading-7 text-white/85">
              <p><b className="text-white">{along.stations.slice(0, 2).map((x) => `${x}역`).join("·")}</b>을 지나 집으로 가는 길목입니다.</p>
              {along.alight > 0 && <p>이 동네에 도착하는 이동도 <b className="text-white">+{n(along.alight)}건</b> 늘어납니다.</p>}
              <p className="mt-1 text-[12px] leading-5 text-white/65">수단을 가리지 않은 예상 이동을 지하철 가장 빠른 길에 얹은 값 · 서울시·KT 통신 데이터, 서울교통공사 시간표</p>
            </div>
          </>
        )}
        {(way || (score && along)) && (
          <p className="mt-3 flex flex-wrap gap-1.5 text-[13px] font-semibold text-white/90">
            {way && <span className="rounded-full bg-white/12 px-2.5 py-1">공연장에서 {way.mode === "walk" ? `걸어서 ${way.min}분` : `지하철 ${way.min}분 · ${way.station}역`}</span>}
            {score && along && <span className="rounded-full bg-white/12 px-2.5 py-1">{along.stations[0]}역을 지나가는 관객 +{n(along.pass)}건</span>}
          </p>
        )}
        {a && <div className="mt-4 rounded-2xl bg-white/8 p-4"><p className="mb-2 text-[12px] font-semibold text-white/60">예상 관객 · AI 추정</p><AudienceBig aud={a.inferred} tone="white" stack /></div>}
        {f.trainEventIds.length < 8 && <p className="mt-2 text-[13px] leading-6 text-white/60">{ev.venue} 지난 공연 기록 {f.trainEventIds.length}일로 만든 예보입니다.</p>}
      </section>

      {f.hourly?.[dong.code] && (
        <section className="card mt-3 p-5">
          <p className="text-[15px] font-extrabold">시간대별 {dong.name} 도착 증가 <span className="text-[12px] font-semibold text-ink-3">· 색칠한 칸이 예보 구간</span></p>
          <HourLine values={f.hourly[dong.code]} labels={[-1, 0, 1, 2, 3].map((o) => kHour((f.window.startHour + o + 24) % 24))} />
          {f.spread?.dong[dong.code] && f.spread.days.length > 1 && (
            <div className="mt-3 border-t border-line pt-3">
              <p className="text-[13px] font-bold">지난 공연 {f.spread.days.length}일에는 {dong.name} 도착이 실제로 몇 건 늘었나{f.band?.dong[dong.code] && <span className="num ml-1.5 rounded-full bg-tint px-2 py-0.5 text-[12px] font-extrabold text-navy">절반은 {f.band.dong[dong.code][0] > 0 ? "+" : ""}{n(f.band.dong[dong.code][0])}~+{n(f.band.dong[dong.code][1])}건</span>}</p>
              <Spread values={f.spread.dong[dong.code]} days={f.spread.days} mean={f.hourly[dong.code][1]} band={f.band?.dong[dong.code]} />
              <More label="어느 공연 기록인가요">공연이 끝난 뒤 첫 한 시간 기준입니다. {basisText(f, ev.artist, ev.venue)}. 점에 마우스를 올리면 날짜와 가수가 보입니다.</More>
            </div>
          )}
        </section>
      )}

      {kit && (
        <Section icon="bulb" title="이런 준비가 도움이 됩니다" right={<Tag tone="demo">AI 작성</Tag>}>
          <ul className="card divide-y divide-line px-5">
            {[...kit.checklist.slice(0, 3), ...(kit.foreignTip ? [kit.foreignTip] : [])].map((c) => (
              <li key={c} className="flex items-start gap-3 py-4 text-[15px] font-semibold leading-7"><span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber text-[13px] font-extrabold text-white">✓</span>{c.replace(/^\d+회차 모두 /, "")}</li>
            ))}
          </ul>
          <p className="mt-3 text-[13px] leading-6 text-ink-3">잘 맞는 업종 <b className="text-ink">{kit.topCategories.map((c) => c.name).join(" · ")}</b></p>
          <details className="more"><summary>어떻게 골랐나요</summary><p className="pb-1 text-[12px] leading-5 text-ink-3">{dong.name}에서 밤 9~12시 매출 비중이 높고 예상 관객의 연령·성별과 맞는 업종입니다. 서울시 상권분석서비스 추정매출 기준.</p></details>
        </Section>
      )}
      </details></div>
      {/* PC에서는 오른쪽 칸 */}
      <div className="min-w-0 lg:[&>section:first-child]:mt-0">
      {!isPilot || !shop || !row ? (
        <section className="card mt-6 p-6">
          <h2 className="text-[18px] font-extrabold tracking-tight">{dong.name}은 예보 문자부터 열려 있습니다</h2>
          <p className="mt-2 text-[15px] leading-7 text-ink-2">가게 안내는 <b className="text-ink">두 공연장 근처</b>와 <b className="text-ink">귀갓길 역 주변</b>부터 엽니다. {dong.name}은 사흘 전 예보 문자를 받을 수 있습니다.{along && <> 길목 가게라면 이 숫자에 맞춰 <b className="text-ink">가는 길에 들르는 관객</b>을 위한 포장 메뉴와 티켓 혜택을 준비해 보세요.</>}</p>
          <button type="button" aria-pressed={alertOn} className={`btn mt-4 w-full ${alertOn ? "btn-ghost" : "btn-accent"}`} onClick={() => actions.set({ alertDongs: alertOn ? (st.alertDongs ?? []).filter((c) => c !== dong.code) : [...(st.alertDongs ?? []), dong.code] })}>{alertOn ? "✓ 신청했습니다 (시연)" : `${dong.name} 예보 문자 받기`}</button>
          <p className="mt-2 text-[12px] text-ink-3">시연이라 전화번호를 받지 않고, 실제 문자도 보내지 않습니다.</p>
        </section>
      ) : showForm ? (
        <form id="prepare" onSubmit={submit} className="mt-4 lg:mt-0">
          {st.guide?.eventId===ev.id && st.guide?.shopId===shop.id && !editing && canPrepare && <div className="mb-3 rounded-2xl bg-tint p-3">
            <p className="mb-2 text-[13px] font-bold text-ink-2">{shop.name} · {minP?minP+"명 선택":"조건 없이"} · {manual&&minP?"직접 확인":"자동 확정"}</p>
            <p className="mb-2 text-[13px] text-ink-2">{minP}명이 선주문하면 연장 비용 {model.extra.toLocaleString("ko-KR")}원과 수수료를 빼고 {(economics(afterFee(model),minP)?.net??0).toLocaleString("ko-KR")}원이 남아요</p>
            <button type="submit" disabled={!economics(model,minP)} className="btn btn-primary w-full">이 조건으로 {untilLabel(until)}까지 등록 →</button>
          </div>}
          <ShopStrategy model={model} people={minP} onChange={setModel} onApply={setMinP}/>
          {earlier && <button type="button" className="subaction mt-2" onClick={()=>{ setModel(earlier.model??BASE); setQty(earlier.takeoutQty); setMinP(earlier.minPeople??0); setMain(earlier.mainMenu??""); setPrice(earlier.price); setManual(!!earlier.manual); setLastOrderLead(earlier.lastOrderLead??15); setMenu(earlier.specialMenu); setTicket(earlier.ticketSet??""); }}>다른 회차의 비용·메뉴·인원 불러오기</button>}


          <fieldset className="mt-6">
            <legend className="flex items-center gap-2 text-[16px] font-extrabold"><Icon name="late-open" size={36} />몇 시까지 여시나요?</legend>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">{options.map(([k, l]) => <button key={k} type="button" className="chip relative px-1 text-[14px]" aria-pressed={until === k} onClick={() => setUntil(k)}>{l}{k === recUntil && <span className="absolute -top-2 right-1 rounded-full bg-lamp px-1.5 text-[10px] font-extrabold leading-4 text-ink">추천</span>}</button>)}</div>
            <p className="mt-2 text-sm text-ink-2" role="status">{recFor!==null && <>예상 도착 {fmtMin(recFor)} · </>}{timeLeft<lastOrderLead?"마지막 주문에 늦어요. 마감이나 주문 시간을 조정하세요.":timeLeft >= meal ? <b className="text-mint">마감까지 {timeLeft}분 · 식사 가능</b> : canPrepare ? "포장만 가능해요." : "마감을 늦추거나 포장을 선택하세요."}</p>
          </fieldset>
          <fieldset className="mt-6">
            <legend className="flex items-center gap-2 text-[16px] font-extrabold"><Icon name="crowd" size={36} />몇 명이 미리 고르면 늦게까지 여시겠어요?</legend>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">{(MIN.some(([n])=>n===minP)?MIN:[...MIN,[minP,minP+"명"] as [number,string]]).map(([k, l]) => <button key={k} type="button" className="chip px-1 text-[14px]" aria-pressed={minP === k} onClick={() => setMinP(k)}>{l}</button>)}</div>
            {minP>0 && !saved?.lockedAt && <><label className="mt-3 flex min-h-11 items-center gap-2 text-sm font-bold"><input type="checkbox" checked={manual} onChange={e=>setManual(e.target.checked)} />인원이 모이면 직접 최종 확정</label>
              <p className="text-[13px] text-ink-2">{manual?"기준 도달 후 사장님 확인이 필요해요.":minP+"명이 모이면 자동 확정돼요."} 확정 후 선택이 취소돼도 마감은 유지돼요.</p></>}
          </fieldset>
          <div className="mt-5">
            <p className="font-bold">마지막 주문 · {fmtMin(toMin(until)-lastOrderLead)}</p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="마감 몇 분 전 주문을 마치나요">
              {[0,15,30,45].map(m=><button type="button" key={m} className="chip" aria-pressed={lastOrderLead===m} onClick={()=>setLastOrderLead(m)}>{m?m+"분 전":"마감까지"}</button>)}
            </div>
          </div>
          <details className="fold mt-4"><summary>포장 {qty}개 · 메뉴와 티켓 혜택</summary>
          <fieldset className="mt-6">
            <legend className="flex items-center gap-2 text-[16px] font-extrabold"><Icon name="takeout" size={36} />포장은 몇 개까지 되나요?</legend>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">{QTY.map(([k, l]) => <button key={k} type="button" className="chip px-1 text-[14px]" aria-pressed={qty === k} onClick={() => setQty(k)}>{l}</button>)}</div>
          </fieldset>
          <div className="mt-6">
            <label htmlFor="main" className="flex items-center gap-2 text-[16px] font-extrabold"><Icon name="special-menu" size={36} />대표 메뉴와 가격대</label>
            <input id="main" className="field mt-2" maxLength={20} placeholder={shop?.mainMenu ? `예: ${shop.mainMenu.name}` : "예: 국밥"} value={main} onChange={(e) => setMain(e.target.value)} />
            <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="가격대">{PRICE.map((k) => <button key={k} type="button" className="chip px-1 text-[14px]" aria-pressed={(price || shop?.mainMenu?.price) === k} onClick={() => setPrice(k)}>{k}</button>)}</div>
          </div>
          <div className="mt-6">
            <label htmlFor="menu" className="flex items-center gap-2 text-[16px] font-extrabold"><Icon name="special-menu" size={36} />그날만 파는 메뉴 <span className="text-[13px] font-semibold text-ink-3">없으면 비워 두세요</span></label>
            <input id="menu" className="field mt-2" maxLength={30} placeholder="예: 앵콜 국밥 세트 9,000원" value={menu} onChange={(e) => setMenu(e.target.value)} />
          </div>
          <div className="mt-6">
            <label htmlFor="ticket" className="flex items-center gap-2 text-[16px] font-extrabold"><Icon name="ticket-gift" size={36} />공연 티켓 보여 주면 <span className="text-[13px] font-semibold text-ink-3">없으면 비워 두세요</span></label>
            <input id="ticket" className="field mt-2" maxLength={24} placeholder="예: 음료 1잔, 교자 3개 추가" value={ticket} onChange={(e) => setTicket(e.target.value)} />
            <p className="mt-1.5 text-[13px] text-ink-3">관객이 그날 공연 티켓(종이·휴대폰)을 보여 주면 드립니다. <b className="text-pink-2">혜택이 있는 가게는 관객 화면에서 먼저 보입니다.</b></p>
          </div>
          <div className="mt-6">
            <p className="text-[16px] font-extrabold">음식 사진 <span className="text-[13px] font-semibold text-ink-3">없어도 됩니다</span></p>
            <div className="mt-2 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {photo && <img src={photo} alt="올린 음식 사진" className="h-20 w-20 rounded-2xl object-cover" />}
              <label className="btn btn-ghost cursor-pointer focus-within:ring-2 focus-within:ring-navy">
                {photo ? "다시 찍기·고르기" : "사진 찍기·고르기"}
                <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setPhoto(await shrink(f)); }} />
              </label>
              {photo && <button type="button" className="min-h-[44px] px-2 text-[14px] font-semibold text-ink-3" onClick={() => setPhoto(undefined)}>지우기</button>}
            </div>
            <p className="mt-1.5 text-[13px] text-ink-3">관객이 가게를 고를 때 함께 보입니다. 시연에서는 이 기기에만 저장됩니다.</p>
          </div>
          </details>
          <button className="btn btn-primary mt-4 w-full" disabled={!canPrepare || !economics(model,minP)} type="submit">{editing?"변경 저장":minP ? minP+"명 모이면 "+untilLabel(until)+"까지 · 등록":untilLabel(until)+"까지 영업 등록"}</button>
          <p className="mt-2 text-center text-xs text-ink-3">기본 등록 무료 · 이 기기에서만 작동하는 시연</p>
          {editing && <button type="button" className="btn btn-ghost mt-2 w-full" onClick={() => setEditing(false)}>취소</button>}
        </form>
      ) : (
        <section id="done" className="mt-6 scroll-mt-4">
          <div className="card p-6">
            <div className="flex items-center gap-3">
              {row.confirmed ? <Hechi pose="cheer" h={76} /> : <Icon name="crowd" size={56} />}
              <div>
                <h2 className="text-[20px] font-extrabold leading-8 tracking-tight">{row.closed?"이번 회차 영업 종료":row.waiting ? "인원이 모였어요" : row.minPeople === 0 ? "등록 끝났습니다" : row.confirmed ? "연장영업 확정" : <><span className="num text-[30px] leading-8 text-navy">{row.need}명</span> 더 모이면 {row.manual?"직접 결정":"확정"}</>}</h2>
                <p className="text-[14px] text-ink-2">{untilLabel(row.extendedUntil)}까지{row.takeoutQty ? ` · 포장 ${row.takeoutQty}개` : ""}{row.mainMenu ? ` · ${row.mainMenu}${row.price ? ` ${row.price}` : ""}` : ""}{row.specialMenu ? ` · ${row.specialMenu}` : ""}{!row.local ? " · 시연용 등록" : ""}</p>
              </div>
            </div>
            {(row.ticketSet || row.photo) && (
              <div className="mt-3 flex items-center gap-3 rounded-2xl bg-night-3 p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {row.photo && <span className="relative shrink-0"><img src={row.photo} alt="" className="h-16 w-16 rounded-xl object-cover" />{row.photoExample && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] font-semibold text-white">예시 사진</span>}</span>}
                <p className="text-[14px] leading-6 text-ink-2">{row.ticketSet ? <>공연 티켓 보여 주면 <b className="text-navy">{row.ticketSet}</b></> : "관객이 가게를 고를 때 이 사진이 함께 보입니다."}</p>
              </div>
            )}
            {row.minPeople > 0 && (
              <div className="mt-4">
                <div className="h-4 overflow-hidden rounded-full bg-night-3"><div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (row.preselect / row.minPeople) * 100)}%`, background: row.confirmed ? "#0c8f5a" : "#2468f2" }} /></div>
                <p className="num mt-1.5 text-[14px] text-ink-2">미리 고른 관객 <b className="text-ink">{row.preselect}명</b> / 최소 {row.minPeople}명</p>
              </div>
            )}
            <p className="mt-5 text-[12px] text-ink-3"><Tag tone="demo">시연 숫자</Tag> {row.local?"이 기기에서 만든 기록":"예시 기록 + 이 기기 기록"}</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-night-3 p-4 text-center"><p className="num text-[32px] font-extrabold leading-none">{row.preselect}<span className="text-[16px]">명</span></p><p className="mt-1.5 text-[14px] font-bold text-ink-2">미리 고른 관객</p></div>
              <div className="rounded-2xl bg-night-3 p-4 text-center"><p className="num text-[32px] font-extrabold leading-none">{row.linked + row.walkin}<span className="text-[16px]">명</span></p><p className="mt-1.5 text-[14px] font-bold text-ink-2">QR {row.scans}건으로 확인한 방문</p></div>
            </div>

            {row.waiting && <p className="notice">{chosen?"일행 "+(chosen.people??1)+"명 한 팀이에요. 이 팀이 취소하면 선택이 0명으로 줄어요.":""} 영업을 확정하면 선택이 줄어도 안내한 마감 시각은 유지해요.</p>}
            {row.waiting && <button className="btn btn-primary mt-3 w-full" type="button" onClick={()=>actions.confirm(ev.id,shop.id)}>{untilLabel(row.extendedUntil)}까지 영업 확정하기</button>}
            {row.confirmed && row.need>0 && <p className="notice">취소로 {row.need}명이 부족해요. 안내한 마감은 유지하고 준비량을 조절하세요.</p>}
            {row.local && !row.closed && <ShiftPlan model={saved?.model??BASE} row={row} st={st} eventId={ev.id} inflow={score ? Math.round(score.value-(score.usual??0)) : undefined}/>}
            {row.local && !row.closed && <Link className="btn btn-primary mt-3 w-full" href={chosen && row.confirmed && !chosen.visitedAt ? `/visit?s=${shop.id}&e=${ev.id}` : chosen?.visitedAt ? "/report" : "/audience"} onClick={()=>actions.set({eventId:ev.id,shopId:shop.id,dong:shop.dong,guide:{eventId:ev.id,shopId:shop.id}})}>{chosen?.visitedAt?"우리 가게 실적 보기":chosen && row.confirmed?"QR 방문 확인하기":"관객 화면에서 우리 가게 보기"} →</Link>}
            {saved && <ClosingLog key={ev.id+shop.id+String(saved.closing!==undefined)} reg={saved}/>}
            {row.local && <Link className="subaction" href="/policy">선주문 수수료 계산 →</Link>}
            <h3 className="mt-6 text-[16px] font-extrabold">도착 예상 · 10분 단위 반올림</h3>
            {row.slots.length > 0 ? (
              <ul className="mt-2 space-y-2">
                {row.slots.map((s) => (
                  <li key={s.t} className="flex items-center gap-3">
                    <span className="num w-[104px] shrink-0 text-[15px] font-bold">{kClock(s.t)}</span>
                    <span className="h-5 flex-1 overflow-hidden rounded-md bg-night-3"><i className="block h-full rounded-md bg-navy" style={{ width: `${(s.n / maxSlot) * 100}%` }} /></span>
                    <span className="num w-10 text-right text-[15px] font-extrabold">{s.n}명</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 rounded-2xl bg-night-3 p-4 text-[14px] leading-6 text-ink-2">아직 고른 관객이 없습니다. 관객이 우리 가게를 고르면, 몇 시에 몇 명이 오는지 여기에 나옵니다.</p>}
            <button type="button" className="btn btn-ghost mt-4 w-full" onClick={() => { setUntil(row.extendedUntil ?? "23:30"); setQty(row.takeoutQty ?? 30); setMenu(row.specialMenu ?? ""); setMain(row.mainMenu ?? ""); setPrice(row.price ?? ""); setTicket(row.ticketSet ?? ""); setPhoto(row.photoExample ? undefined : row.photo); setManual(!!saved?.manual); setLastOrderLead(saved?.lastOrderLead??15); setModel(saved?.model??BASE); setMinP(row.minPeople); setEditing(true); }}>{row.closed?"다시 영업 등록하기":"준비 내용 바꾸기"}</button>
            {row.local && !row.closed && <details className="mt-3">
              <summary className="cursor-pointer py-3 text-[13px] text-ink-2">오늘 준비를 이어가기 어려우신가요?</summary>
              <p className="text-sm">이번 회차의 새 선택을 중단하고, 이 브라우저의 기존 일행에는 다른 가게를 안내합니다.</p>
              <button type="button" className="subaction !text-warn" onClick={()=>{if(window.confirm("이 회차의 영업을 종료할까요? 기존 선택과 방문 기록은 유지됩니다."))actions.close(ev.id,shop.id);}}>영업 종료하고 다른 가게 안내</button>
            </details>}
          </div>

          {row.confirmed && <div id="qr" className="card mt-4 scroll-mt-4 p-6 text-center">
            <h3 className="flex items-center justify-center gap-2 text-[17px] font-extrabold"><Icon name="qr-scan" size={36} />가게에 붙여 두는 QR</h3>
            <p className="mt-1 text-sm text-ink-2">{ev.date} · {ev.artist} · {shop.name} · 시연</p>
            <div className="mx-auto mt-4 inline-block rounded-2xl border border-line bg-white p-3">{mounted && <QRCodeSVG value={`${origin}/visit?s=${shop.id}&e=${ev.id}`} size={168} level="M" fgColor="#191f28" />}</div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Link className="btn btn-primary" href={`/visit?s=${shop.id}&e=${ev.id}`}>관객처럼 찍어 보기</Link>
              <Link className="btn btn-ghost" href={`/poster?s=${shop.id}&e=${ev.id}`}>포스터로 인쇄</Link>
            </div>
          </div>}
        </section>
      )}

      <Section icon="calendar" title="우리 동네 공연 달력" sub={`${dong.name}${dong.pass ? "을 관객이 지나가는 밤" : "으로 관객이 향하는 밤"} · 앞으로 ${new Set(nights.map((x) => x.ev.date)).size}일`}>
        <div className="mb-3 space-y-1.5">
          {byVenue.map((v) => (
            <p key={v.venue} className="num rounded-2xl bg-night-3 px-4 py-3 text-[14px] leading-6 text-ink-2"><b className="text-ink">{v.venue}</b> 공연 {v.count}번 평균 · 끝난 뒤 한 시간 · {v.m ? <>평소 {n(v.usual)}건 → <b className="text-ink">{n(v.usual + v.value)}건 ({fmtMult(v.m)})</b></> : <b className="text-ink">평소보다 +{n(v.value)}건</b>}</p>
          ))}
        </div>
        <ul className="card divide-y divide-line overflow-hidden">
          {(more ? nights : nights.slice(0, 5)).map((x) => {
            const d = now ? dday(x.ev.date, now) : 0;
            const on = x.ev.id === ev.id;
            return (
              <li key={x.ev.id}>
                <button type="button" aria-pressed={on} onClick={() => pickNight(x.ev.id)} className={`flex min-h-[72px] w-full items-center gap-3 px-5 py-3 text-left ${on ? "bg-[#e9f1fe]" : ""}`}>
                  <span className="w-[68px] shrink-0 text-center"><b className="num block text-[17px] font-extrabold leading-6">{Number(x.ev.date.slice(5, 7))}/{Number(x.ev.date.slice(8, 10))}</b><span className="text-[12px] font-bold text-ink-3">{x.ev.weekday}요일</span></span>
                  <span className="min-w-0 flex-1"><b className="block text-[15px] leading-6">{hoursOf(x.f)}</b><span className="block truncate text-[13px] text-ink-2">{x.ev.artist}{x.ev.style ? `(${x.ev.style})` : ""} · {x.ev.venue}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1"><SizeBars level={sizeLevel(sizeOf(x), maxSize)} h={12} /><b className="num text-[12px]">+{n(sizeOf(x))}건</b>{audOf(x.ev.id) && <AudienceGlyph aud={audOf(x.ev.id)!} />}</span>
                  </span>
                  <span className="num shrink-0 rounded-full bg-night-3 px-3 py-1 text-[13px] font-bold text-ink-2">{d === 0 ? "오늘" : `${d}일 뒤`}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <More label="숫자 읽는 법">{f.method === "similar" ? "이동 건수는 같은 가수의 지난 공연, 그리고 관객층이 비슷한 가수의 공연일 기록에 더 큰 비중을 두어 평균한 값입니다." : "이동 건수는 그 공연장 지난 공연일의 평균입니다."} 관객층은 공연 정보로 AI가 추정했습니다.</More>
        {!more && nights.length > 5 && <button type="button" className="btn btn-ghost mt-3 w-full" onClick={() => setMore(true)}>{nights.length - 5}번 더 보기</button>}
      </Section>


      </div>
      <div className="lg:col-span-2 lg:mx-auto lg:w-full lg:max-w-xl">{chosen?.visitedAt?<DemoSteps at={4}/>:!row?.mine?<DemoSteps at={2}/>:null}</div>
    </div>
  );
}
