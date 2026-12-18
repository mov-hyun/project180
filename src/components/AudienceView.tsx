"use client";
import Weather from "./Weather";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BASE, PAYS, won } from "@/lib/strategy";
import { PayIcon, PreorderRules } from "./Rules";
/** 지도 가게 표시에 넣는 음식 종류 그림 */
const FOOD: Record<string, string> = { "한식": "🍚", "카페·디저트": "☕", "일식": "🍣", "치킨·호프": "🍗", "분식": "🍢", "양식": "🍝", "주점": "🍶", "고기구이": "🥩", "중식": "🥟" };
import type { Ev, Home, Shop, Station, Transit } from "@/lib/types";
import { dday, dowKey, encoreOdds, encoreRange, endMin, fmtMin, fmtMult, kClock, kDate, planFor, planMid, toMin, walkMin, type StayPlan } from "@/lib/calc";
import { aggregate } from "@/lib/agg";
import { useEvent, VENUE_POS } from "@/lib/event";
import { actions, useStore } from "@/lib/store";
import {stationMatches, stationLabel} from "@/lib/stationSearch";
import DemoSteps from "./DemoSteps";
import AiPick from "./AiPick";
import PosterStrip from "./PosterStrip";
import LiveTrains from "./LiveTrains";
import EatsStrip, { rankStops, type Eats, type StopInfo } from "./EatsStrip";
import { routeLegs, type RailNet } from "@/lib/railpath";
import { DirFriend, dirOf, Icon, Section, Tag, More, SwapNote, LINE_COLOR } from "./ui";

const ForecastMap = dynamic(() => import("./ForecastMap"), { ssr: false, loading: () => <div className="h-56 animate-pulse rounded-[22px] bg-night-3" /> });
const QUICK = ["강남", "홍대입구", "노원", "서울역", "사당", "천호", "고속터미널", "김포공항"];
/** 음식 테마: 비슷한 업종을 묶어 한 번에 본다 */
const THEMES = [
  { key: "한식", img: "hansik", cats: ["한식", "고기구이"] }, { key: "일식", img: "ilsik", cats: ["일식"] },
  { key: "치킨·호프", img: "hof", cats: ["치킨·호프", "주점"] }, { key: "분식", img: "bunsik", cats: ["분식"] },
  { key: "양식", img: "yangsik", cats: ["양식"] }, { key: "중식", img: "jungsik", cats: ["중식"] }, { key: "카페·디저트", img: "cafe", cats: ["카페·디저트"] },
];
const themeOf = (cat: string) => THEMES.find((x) => x.cats.includes(cat));
const DOW_LABEL = { weekday: "평일", saturday: "토요일", holiday: "일요일·공휴일" } as const;

type Mode = "subway" | "train" | "express" | "bus";
const MODES: [Mode, string][] = [["subway", "지하철"], ["train", "KTX·SRT"], ["express", "고속·시외버스"], ["bus", "시내·광역버스"]];
/** station: 지하철로 갈아타러 가는 역(없으면 가게에서 걸어감) · board: 역에 내려 타는 곳까지 가서 기다리는 여유(분) */
const MODE_ICON: Record<Mode, string> = { subway: "last-train", train: "ktx", express: "express-bus", bus: "city-bus" };
type Hub = { id: string; label: string; station?: string; board: number };
const HUBS: Record<Exclude<Mode, "subway">, Hub[]> = {
  train: [{ id: "suseo", label: "수서역", station: "수서", board: 15 }, { id: "seoul", label: "서울역", station: "서울역", board: 15 }, { id: "yongsan", label: "용산역", station: "용산", board: 15 }, { id: "cheongnyangni", label: "청량리역", station: "청량리", board: 15 }, { id: "yeongdeungpo", label: "영등포역", station: "영등포", board: 15 }],
  express: [{ id: "dongseoul", label: "동서울터미널", station: "강변", board: 15 }, { id: "gosok", label: "서울고속버스터미널", station: "고속터미널", board: 15 }, { id: "nambu", label: "남부터미널", station: "남부터미널", board: 15 }],
  bus: [{ id: "near", label: "가게 근처 정류장", board: 0 }, { id: "jamsil", label: "잠실광역환승센터", station: "잠실", board: 10 }, { id: "gangnam", label: "강남역 정류장", station: "강남", board: 10 }, { id: "sadang", label: "사당역 정류장", station: "사당", board: 10 },
    { id: "yangjae", label: "양재역 정류장", station: "양재", board: 10 }, { id: "gangbyeon", label: "강변역 정류장", station: "강변", board: 10 }, { id: "seoulst", label: "서울역버스환승센터", station: "서울역", board: 10 },
    { id: "cheonho", label: "천호역 정류장", station: "천호", board: 10 }, { id: "hapjeong", label: "합정역 정류장", station: "합정", board: 10 }, { id: "cheongnyangni-bus", label: "청량리역환승센터", station: "청량리", board: 10 }],
};
const HELP: Record<Exclude<Mode, "subway">, string> = { train: "예매한 열차의 출발 시각", express: "예매한 버스의 출발 시각", bus: "버스 앱에서 본 탈 버스(막차) 시각" };
const raw = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
/** 타는 곳·차 시각 → 막차 역산에 쓰는 형식. 지하철로 이동하는 구간은 그날 지하철 막차도 넘지 않게 한다 */
function viaHome(transit: Transit, hub: Hub, dep: number, dk: "weekday" | "saturday" | "holiday"): Home | undefined {
  const all = (m: number) => ({ weekday: raw(m), saturday: raw(m), holiday: raw(m) });
  if (!hub.station) return { station: hub.label, lines: [], options: [{ boarding: transit.boardingStations[0].id, lastDeparture: all(dep), rideMin: 0, route: "걸어서", transfers: 0, exact: true, walkMin: 5 }] };
  const h = transit.homes.find((x) => x.station === hub.station);
  if (!h) return undefined;
  const ix = { weekday: 0, saturday: 1, holiday: 2 }[dk];
  // 길목 역에서 타는 곳까지: 그 역의 지하철 막차와 예매한 차 시각 가운데 이른 쪽
  const mid = h.mid && Object.fromEntries(Object.entries(h.mid).map(([k, m]) => { const t = raw(Math.min(toMin(m[ix] as string), dep - hub.board - m[3])); return [k, [t, t, t, m[3], m[4]] as [string, string, string, number, string]]; }));
  return { station: hub.label, lines: h.lines, mid, options: h.options.map((o) => ({ ...o, lastDeparture: all(Math.min(toMin(o.lastDeparture[dk]), dep - hub.board - o.rideMin)) })) };
}

export default function AudienceView({ events, venues, crowd, posters = {}, eats = null, midCrowd = {} }: { /** 공연별 길목 역 동네의 도착 예보(건) */ midCrowd?: Record<string, Record<string, number>>; eats?: Eats | null; posters?: Record<string, { url: string; page: string; from: string }>; events: Ev[]; /** 공연장별 가게·탑승역·막차 자료 주소 */ venues: Record<string, { shops: Shop[]; stations: Station[]; transit: string }>; crowd: Record<string, number[]> }) {
  const { ev: ev0, swappedFrom, now, setEvent } = useEvent(events, { upcomingOnly: true, pastTypes: ["baseball"] });
  // 프로야구는 공연이 아니라 경기
  const game = ev0.type === "baseball";
  const W = game ? "경기" : "공연", WN = game ? "경기는" : "공연은", WP = game ? "경기장" : "공연장";
  const V = venues[ev0.venue] ?? venues["KSPO DOME"];
  const shops = V.shops, stations = V.stations;
  // 끝나는 시각 기준: 공식(또는 가정) 종료 / 앵콜 포함 예상. 앵콜 기준을 고르면 머무는 시간·막차·가게 목록을 모두 그 시각으로 다시 계산한다
  // 기본은 앵콜 포함 예상(늦게 끝나는 쪽): 일찍 끝날 줄 알고 움직였다가 막차를 놓치는 쪽이 더 큰 손해라서
  const [encPick, setByEncore] = useState<boolean>();
  const encoreEnd = ev0.encore && ev0.encore.endMin > endMin(ev0) ? ev0.encore.endMin : null;
  const byEncore = (encPick ?? true) && encoreEnd !== null;
  const ev: Ev = byEncore && encoreEnd ? { ...ev0, durationMin: encoreEnd - toMin(ev0.start), endAssumed: true } : ev0;
  const games = events.filter((e) => e.type === "baseball");
  const st = useStore();
  const [transitBy, setTransitBy] = useState<Record<string, Transit>>({});
  const transit: Transit | null = transitBy[V.transit] ?? null;
  const [err, setErr] = useState(false);
  const [group,setGroup]=useState<boolean|null>(null);
  const [q, setQ] = useState("");
  const [pay, setPay] = useState<string>(PAYS[0]);
  const [more, setMore] = useState(false);
  const [selectedParty, setParty] = useState<number>();
  const party = selectedParty ?? (st.guide?.eventId===ev.id?4:2);
  const [theme, setTheme] = useState("all");
  const [where, setWhere] = useState<"way" | "near" | null>(null);
  const tUrl = V.transit;
  useEffect(() => { let off = false; fetch(tUrl).then((r) => r.json()).then((d: Transit) => { if (!off) setTransitBy((m) => ({ ...m, [tUrl]: d })); }).catch(() => setErr(true)); return () => { off = true; }; }, [tUrl]);
  const mode: Mode = st.via?.mode ?? "subway";
  const hubs = mode === "subway" ? [] : HUBS[mode];
  // 버스는 목록에 없는 역 정류장도 고를 수 있다("st:역이름")
  const anyStop: Hub | undefined = mode === "bus" && st.via?.hub?.startsWith("st:") ? { id: st.via.hub, label: `${st.via.hub.slice(3)}역 정류장`, station: st.via.hub.slice(3), board: 10 } : undefined;
  const hub = anyStop ?? hubs.find((h) => h.id === st.via?.hub) ?? hubs[0];
  const dep = st.via?.dep;
  const homeName = mode === "subway" ? st.home ?? "강남" : hub.label;   // 처음 온 사람에게는 강남역을 예시로 보여 준다
  const demoHome = mode === "subway" && st.home === undefined;
  const dk = dowKey(ev);
  const home: Home | undefined = !transit || q.trim() ? undefined : mode === "subway" ? transit.homes.find((h) => h.station === homeName) : dep ? viaHome(transit, hub, dep, dk) : undefined;
  // 프로야구는 지난 경기 기록으로 보므로, 시연용 가게 등록을 경기일처럼 붙인다
  const agg = aggregate(ev.type === "baseball" ? { ...ev, kind: "upcoming" } : ev, shops, st, now ?? new Date(ev.date));
  const end = endMin(ev);
  const plans = useMemo(() => {
    if (!home) return [];
    return agg.rows.filter((r) => r.registered && !r.closed).map((r) => {
      const plan = r.shop.via ? planMid(ev, r.shop, home, r.extendedUntil ?? r.shop.closesAt) : planFor(ev, r.shop, home, stations, r.extendedUntil ?? r.shop.closesAt);
      const opts: Shop["stayOptions"] = [...r.shop.stayOptions.filter((o) => o.type !== "포장"), ...(r.takeoutQty ? [{ type: "포장" as const, minutes: 10 }] : [])];
      return plan ? { r, plan, fits: opts.filter(o=>o.minutes<=plan.stayMin && plan.arriveShop<=plan.closeMin-(r.lastOrderLead??0)) } : null;
    }).filter((x): x is { r: (typeof agg.rows)[number]; plan: StayPlan; fits: Shop["stayOptions"] } => !!x).sort((a, b) => Number(b.r.local) - Number(a.r.local) || Number(!!b.r.ticketSet) - Number(!!a.r.ticketSet) || b.plan.stayMin - a.plan.stayMin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, q, st.visits, st.home, hub?.id, dep, transit, ev.id, end, st.regs, st.sels, shops]);
  const mine = st.sels.filter(s=>s.eventId===ev.id);
  const active = mine.find(s=>!s.visitedAt);
  const guide = st.guide?.eventId===ev.id ? st.guide.shopId : undefined;
  const focusId = active?.shopId ?? guide ?? mine.at(-1)?.shopId;
  const allFit = plans.filter(p=>p.fits.length>0).sort((a,b)=>Number(b.r.shop.id===focusId)-Number(a.r.shop.id===focusId));
  const focus = allFit.find(p=>p.r.shop.id===focusId);
  const openN = allFit.filter(p=>p.r.confirmed).length;
  const waitingN = allFit.length-openN;
  const confirmedOnly = !waitingN || (openN>0 && (group ?? focus?.r.confirmed ?? true));
  const ok = allFit.filter(p=>p.r.confirmed===confirmedOnly);
  const wayN = ok.filter(p=>p.r.shop.via).length;
  const nearN = ok.length-wayN;
  const side = !wayN ? "near" : !nearN ? "way" : where ?? (focus && focus.r.confirmed===confirmedOnly && !focus.r.shop.via ? "near" : "way");
  const goHome = (name:string) => { actions.set({home:name}); setQ(""); clearFilters(); };
  const qr = active && focus?.r.confirmed && focus.fits.some(o=>o.type===active.mode) ? active : null;
  function clearFilters(){setWhere(null);setTheme("all");setMore(false);setGroup(null);}
  const sideOk = ok.filter((p) => (side === "way") === !!p.r.shop.via);
  const wayVia = ok.find((p) => p.r.shop.via)?.r.shop.via;
  const wayDir = wayVia ? dirOf(VENUE_POS[ev.venue], wayVia) : null;
  const wayStations = [...new Set(ok.filter((p) => p.r.shop.via).map((p) => p.r.shop.via!.station))];
  const themes = THEMES.map((x) => ({ ...x, n: sideOk.filter((p) => x.cats.includes(p.r.shop.category)).length })).filter((x) => x.n > 0);
  const picked = themes.find((x) => x.key === theme);
  const shown = picked ? sideOk.filter((p) => picked.cats.includes(p.r.shop.category)) : sideOk;
  // 지도에는 탭(집 가는 길·공연장 근처)과 상관없이 갈 수 있는 가게를 모두 찍는다. 추천 역 주변 가게가 빠지지 않게.
  const mapPins = picked ? ok.filter((p) => picked.cats.includes(p.r.shop.category)) : ok;
  const ref=shown[0];
  const best=ref?.plan;
  const orphans = mine.filter((s) => !s.visitedAt && !allFit.some((p) => p.r.shop.id === s.shopId && p.fits.some((o) => o.type === s.mode)));
  // 실제 음식점 좌표는 가게 목록이 열릴 때 한 번만 받는다
  const [heat, setHeat] = useState<[number, number][]>();
  const wantHeat = !!eats && !!home;
  useEffect(() => {
    if (!wantHeat) return;
    let off = false;
    fetch("/data/eats-points.json").then((r) => (r.ok ? r.json() : null)).then((d: { points: [number, number][] } | null) => { if (!off && d) setHeat(d.points); }).catch(() => {});
    return () => { off = true; };
  }, [wantHeat]);
  // 귀가 경로: 막차 계산이 고른 가장 빠른 길을 역 순서로 풀어 지도에 그린다
  const [net, setNet] = useState<RailNet | null>(null);
  const wantNet = !!home;
  useEffect(() => {
    if (!wantNet) return;
    let off = false;
    fetch("/data/railnet.json").then((r) => (r.ok ? r.json() : null)).then((d: RailNet | null) => { if (!off && d) setNet(d); }).catch(() => {});
    return () => { off = true; };
  }, [wantNet]);
  const dest = mode === "subway" ? homeName : hub?.station;
  // 가장 빠른 길: 공연장에서 타는 역까지 걷는 시간 + 지하철 타는 시간(타는 시간만 보면 먼 역까지 걸어가라고 나온다)
  const toBoard = (id: string) => { const b = transit?.boardingStations.find((x) => x.id === id), v = VENUE_POS[ev.venue]; return b && v ? walkMin(v.lat, v.lng, b.lat, b.lng) : 0; };
  const bestOpt = home && dest ? [...home.options].sort((a, b) => toBoard(a.boarding) + a.rideMin - (toBoard(b.boarding) + b.rideMin))[0] : undefined;
  const cannotBoard=!!home && !!dest && home.options.length>0 && home.options.every(o=>end+15+toBoard(o.boarding)>toMin(o.lastDeparture[dk]));
  const latestEnd=home?.options.length && dest ? Math.max(...home.options.map(o=>toMin(o.lastDeparture[dk])-toBoard(o.boarding)-15)) : null;
  const boardName = bestOpt ? transit?.boardingStations.find((b) => b.id === bestOpt.boarding)?.name : undefined;
  const legs = net && bestOpt && boardName && dest ? routeLegs(net, boardName, dest, bestOpt.route) : null;
  const pathNames = legs ? legs.flatMap((l, i) => (i ? l.stops.slice(1) : l.stops)) : [];
  const path = net ? pathNames.map((s) => net.stations[s]).filter(Boolean) : [];
  // 호선별로 나눈 경로(노선 색)와 환승역
  const lineColor = (l: string) => LINE_COLOR[Number(l)] ?? "#0b7a70";
  const pathLegs = net && legs ? legs.map((l) => ({ color: lineColor(l.line), coords: l.stops.map((s) => net.stations[s]).filter(Boolean) })) : [];
  const xfers = net && legs ? legs.slice(1).map((l, i) => ({ name: l.stops[0], lat: net.stations[l.stops[0]]?.[0], lng: net.stations[l.stops[0]]?.[1], colors: [lineColor(legs[i].line), lineColor(l.line)] as [string, string] })).filter((x) => x.lat !== undefined) : [];
  // 길목 역 정보: 도착 예보, 거기서 집까지, 지금 갈 수 있는 참여 가게 수
  const midNames = Object.keys(home?.mid ?? {});
  const xferNames = legs ? legs.slice(1).map((l) => l.stops[0]) : [];   // 갈아타는 역: 어차피 내리는 곳
  const stopInfo: Record<string, StopInfo> = Object.fromEntries(midNames.map((s) => [`mid:${s}`, { inc: midCrowd[ev.id]?.[s], toHome: home?.mid?.[s]?.[3], shops: ok.filter((p) => p.r.shop.via?.station === s).length, onPath: legs ? pathNames.includes(s) : undefined, xfer: xferNames.includes(s) }]));
  const ranked = eats ? rankStops(eats, midNames.map((s) => `mid:${s}`), stopInfo) : [];
  const stops = net && legs ? [
    ...legs.slice(1).map((l) => l.stops[0]).filter((s) => net.stations[s] && ranked[0]?.p.id !== `mid:${s}`).map((s) => ({ lat: net.stations[s][0], lng: net.stations[s][1], label: `${s} 환승` })),
    ...ranked.slice(0, 1).map((r) => ({ lat: r.p.lat, lng: r.p.lng, label: `추천 ${r.p.name} · 식당 ${r.p.total}곳`, tone: "pick" as const })),
    ...(dest && net.stations[dest] ? [{ lat: net.stations[dest][0], lng: net.stations[dest][1], label: `${dest} 도착`, tone: "end" as const }] : []),
  ] : [];
  const showShop = (id: string) => {
    const p = ok.find((x) => x.r.shop.id === id);
    if (!p) return;
    setWhere(p.r.shop.via ? "way" : "near"); setTheme("all"); setMore(true);
    setTimeout(() => document.getElementById(`shop-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  };
  const tx = (s: string) => (game ? s.replaceAll("공연", "경기").replaceAll("앵콜", "9회말") : s);
  const matches = transit && q.trim() ? transit.homes.filter((h) => stationMatches(h.station,q)).slice(0, 8) : [];
  return (
    <div className="mx-auto max-w-xl lg:grid lg:max-w-none lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-x-10">
      {/* PC에서는 왼쪽 칸 */}
      <div className="min-w-0">
      <h1 className="h1">{W} 끝나고, 막차 전까지<br/>어디서 몇 분 먹을 수 있을까?</h1>
      <details className="fold mt-3" key={ev.id}>
        <summary><b>{ev.artist} · {kDate(ev.date,ev.weekday)} {ev.start}</b><span className="text-navy ml-2"> 변경</span></summary>
        <PosterStrip posters={posters} events={events} current={ev0} now={now} onPick={id=>{setByEncore(undefined);setEvent(id);setQ("");clearFilters();}} games={games}/>
      </details>
      {swappedFrom && <SwapNote from={swappedFrom} to={ev0} what="가게 고르기" />}
      <div className="mt-4">
        <p className="label">무엇을 타고 가세요?</p>
        <div className="mt-1.5 grid grid-cols-4 gap-1.5">
          {MODES.map(([m, l]) => <button key={m} type="button" aria-pressed={mode === m} className="flex min-h-[66px] flex-col items-center justify-center gap-1 rounded-2xl bg-night-3 px-1 py-2 text-[13px] font-bold text-ink-2 aria-pressed:bg-tint aria-pressed:text-navy aria-pressed:ring-2 aria-pressed:ring-navy" onClick={() => { clearFilters(); setQ(''); actions.set({ via: m === "subway" ? undefined : { mode: m, hub: HUBS[m][0].id } }); }}><Icon name={MODE_ICON[m]} size={29} />{l}</button>)}
        </div>
      </div>

      {mode !== "subway" && (
        <div className="mt-4">
          <p className="label">어디서 타세요?</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {hubs.map((h) => <button key={h.id} type="button" aria-pressed={hub.id === h.id} className="chip min-h-[44px] px-3.5 text-[14px]" onClick={() => actions.set({ via: { mode, hub: h.id, dep } })}>{h.label}</button>)}
            {anyStop && <button type="button" aria-pressed className="chip min-h-[44px] px-3.5 text-[14px]">{anyStop.label}</button>}
          </div>
          {mode === "bus" && (
            <div className="mt-2">
              <input aria-label="다른 역 정류장 찾기" className="field" placeholder="다른 역 근처 정류장 · 역 이름으로 찾기" value={q} onChange={(e) => setQ(e.target.value)} />
              {matches.length > 0 && (
                <ul className="mt-1.5 divide-y divide-line border-y border-line">
                  {matches.map((h) => <li key={h.station}><button type="button" className="flex min-h-[48px] w-full items-center justify-between px-1 text-left" onClick={() => { actions.set({ via: { mode, hub: `st:${h.station}`, dep } }); setQ(""); }}><span className="text-[15px] font-bold">{h.station}역 정류장</span><span className="text-[12px] text-ink-3">{h.lines.join("·")}호선 역 근처</span></button></li>)}
                </ul>
              )}
              {q.trim() && transit && matches.length === 0 && <p className="mt-1.5 text-[13px] text-ink-3">지하철 1~9호선 역 이름으로 찾아 주세요.</p>}
            </div>
          )}
          <label className="label mt-4 block" htmlFor="dep">몇 시 차예요? <span className="font-medium text-ink-3">· {HELP[mode]}</span></label>
          <input id="dep" type="time" step={300} className="field mt-1.5" value={dep ? fmtMin(dep) : ""} onChange={(e) => { const v = e.target.value; if (!v) return actions.set({ via: { mode, hub: hub.id } }); const m = toMin(v); actions.set({ via: { mode, hub: hub.id, dep: m < 360 ? m + 1440 : m } }); }} />
          <div className="mt-2 flex flex-wrap gap-2">
            {[60, 90, 120, 150].map((d) => { const t = Math.ceil((end + d) / 10) * 10; return <button key={d} type="button" aria-pressed={dep === t} className="chip min-h-[44px] px-3.5 text-[14px]" onClick={() => actions.set({ via: { mode, hub: hub.id, dep: t } })}>{kClock(t)}</button>; })}
          </div>
          {!dep && <p className="mt-3 text-[14px] text-ink-3">차 시각을 넣으면 그 시각에서 거꾸로 계산해 드립니다.</p>}
        </div>
      )}

      {mode === "subway" && <div className="mt-4">
        <label className="label" htmlFor="home">집에 가는 역</label>
        <input id="home" className="field mt-1.5" placeholder="역 검색 · 강남, Gangnam (1~9호선)" value={q} onChange={(e) => setQ(e.target.value)} />
        {matches.length > 0 && (
          <ul className="card mt-2 divide-y divide-line overflow-hidden">
            {matches.map((h) => <li key={h.station}><button type="button" className="flex min-h-[52px] w-full items-center justify-between px-4 text-left" onClick={() => goHome(h.station)}><span className="text-[15px] font-bold">{h.station}</span><span className="text-[13px] text-ink-3">{h.lines.join("·")}호선</span></button></li>)}
          </ul>
        )}
        {q.trim() && transit && matches.length === 0 && <p className="mt-2 text-[14px] text-ink-3">검색 결과가 없어요. 1~9호선 역명을 한글이나 영어로 입력해 주세요.</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {[...new Set([...QUICK.slice(0,4), homeName])].filter(Boolean).map((n) => <button key={n} type="button" aria-pressed={!q.trim() && homeName === n} onClick={() => goHome(n)} className="chip min-h-[44px] px-3.5 text-[14px]">{n}</button>)}
        </div>
        {demoHome && !q.trim() && <p className="mt-2 text-[13px] text-ink-2">예시로 <b className="text-ink">강남역</b>을 골라 두었습니다. 내 역을 검색해 보세요.</p>}
        {err && <p className="mt-3 rounded-2xl bg-[#fdecec] p-4 text-[14px] text-warn">막차 자료를 불러오지 못했습니다. 새로고침해 주세요.</p>}
      </div>}
      {mode !== "subway" && err && <p className="mt-3 rounded-2xl bg-[#fdecec] p-4 text-[14px] text-warn">교통 자료를 불러오지 못했습니다. 새로고침해 주세요.</p>}

      {mode === "subway" && homeName && transit && !q.trim() && !home && <p className="card mt-5 p-5">‘{homeName}’역은 아직 막차 계산을 지원하지 않습니다.</p>}
      {home && (
        <section className="rise mt-4 rounded-[22px] bg-deep p-4 text-white sm:p-5">
          <p className="text-[13px] font-semibold text-white/85">{ev.venue} → {mode==="subway"?<>{stationLabel(homeName)} · {DOW_LABEL[dk]} 막차 기준</>:hub.label+" · "+kClock(dep!)+" 차 기준"}</p>
          {best && ref ? <>
            <h2 className="mt-1 text-[21px] font-bold leading-snug">{ref.r.shop.name} {ref.r.confirmed?"":"연장되면 "}<span className="text-lamp">{best.stayMin}분</span></h2>
            <div className="arrival-strip my-3">
              {([[end,"종료 예상"],[best.arriveShop,"가게 도착"],[best.leaveShop,"가게 출발"]] as const).map(([m,l])=><div key={l}><span>{l}</span><b>{fmtMin(m)}</b>{m>=1440 && <small>다음 날</small>}</div>)}
            </div>
            <p className="text-[13px]">{mode==="subway"?<>{stationLabel(best.station.name)} 막차 {fmtMin(best.lastDeparture)}{best.lastDeparture>=1440?" (다음 날)":""}</>:<>탑승 기한 {fmtMin(best.lastDeparture)}</>} · 도보 {best.walkToStation}분과 여유 10분 반영</p>
            <a href={"#shop-"+ref.r.shop.id} className="mt-3 flex min-h-11 items-center justify-center rounded-xl bg-white text-sm font-bold text-[#17223a]">{active?.shopId===ref.r.shop.id?"내 선택 확인":ref.r.confirmed?"메뉴와 혜택 보기":ref.r.waiting?"확정 대기 중":ref.r.need+"명 더 모이면 "+(ref.r.manual?"점주 확인":"연장")+" · 메뉴 보기"} ↓</a>
          </> : <div role="status" className="mt-2">
            <h2 className="text-xl font-bold text-lamp">{cannotBoard?"바로 출발해도 탑승이 어려워요":"지금 조건에서는 바로 귀가를 권해요"}</h2>
            {bestOpt && <p className="mt-2 text-sm">{WN} {fmtMin(end)} 종료 예상 · 퇴장 15분 + {boardName}역까지 도보 {toBoard(bestOpt.boarding)}분{mode!=="subway"&&hub.station?" + 지하철 "+bestOpt.rideMin+"분 + 승차 준비 "+hub.board+"분":""}</p>}
            {cannotBoard && <p className="mt-2 text-sm">{latestEnd!==null && latestEnd>=0 ? fmtMin(latestEnd)+"까지 관람을 마쳐야 해요. ":""}더 늦은 차나 다른 교통편을 확인하세요.</p>}
          </div>}
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer py-2 font-bold">종료 시각 바꾸기 · 경로와 날씨</summary>
            <Weather ev={ev} tone="dark"/>
              {encoreEnd && (<>
                <div className="mt-3 flex gap-1.5 rounded-2xl bg-white/10 p-1" role="group" aria-label="끝나는 시각 기준">
                  {([[true, "앵콜까지(비공식 추정)", encoreEnd], [false, ev0.endAssumed ? "추정 종료대로면" : "공식 종료대로면", endMin(ev0)]] as [boolean, string, number][]).map(([k, l, m]) => (
                    <button key={l} type="button" aria-pressed={byEncore === k} onClick={() => setByEncore(k)} className="num min-h-[44px] flex-1 rounded-xl px-2 text-[12px] font-semibold leading-4 text-white/70 aria-pressed:bg-lamp aria-pressed:font-extrabold aria-pressed:text-deep">{l}<b className="block text-[14px]">{kClock(m)}</b></button>
                  ))}
                </div>
                <p className="num mt-1.5 text-[12px] leading-5 text-white/65">{ev0.artist} <b className="text-lamp">{encoreOdds(ev0)}</b>{encoreRange(ev0) && <> · 지난 공연 길이 {encoreRange(ev0)}</>}</p>
              </>)}
            {crowd[ev.id] && <p>지난 {ev.venue} {W} 종료 후 첫 한 시간의 출발 이동은 평소의 {fmtMult(crowd[ev.id][0])}였어요.</p>}
          {best && (
            <>
              <ol className="mt-5 space-y-0">
                {([[kClock(end), byEncore ? "앵콜까지 끝(비공식 추정)" : `${W} 끝${ev.endAssumed ? "(추정)" : ""}`, byEncore ? "encore" : game ? "dome" : "curtain"], [kClock(end + 15), `${WP} 빠져나옴`, "walk"], [kClock(best.leaveShop), `${ref!.r.shop.name}에서 일어날 시간${ref!.r.confirmed ? "" : "(연장되면)"}`, "meal"], ...(mode === "subway" ? [[kClock(best.lastDeparture), `${stationLabel(best.station.name)} 막차`, "last-train"]] : hub.station ? [[kClock(best.lastDeparture), `${stationLabel(best.station.name)}에서 지하철 탑승`, "station"], [kClock(dep!), `${hub.label} 출발`, /터미널/.test(hub.label) ? "express-bus" : "ktx"]] : [[kClock(dep!), "정류장에서 버스 탑승", "city-bus"]])] as [string, string, string][]).map(([t, l, ic], i, arr) => (
                  <li key={l} className="flex items-center gap-3">
                    <span className="flex flex-col items-center self-stretch"><span className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${i === arr.length - 1 ? "bg-lamp" : "bg-white"}`}><Icon name={ic} size={24} /></span>{i < arr.length - 1 && <i className="min-h-2 w-0.5 flex-1 bg-white/20" />}</span>
                    <span className="num w-[108px] py-1.5 text-[16px] font-extrabold">{t}</span><span className="text-[15px] text-white/80">{l}</span>
                  </li>
                ))}
              </ol>
              <More label="계산 방법" tone="dark">{mode === "subway" ? `${stationLabel(best.station.name)} ${best.route} → ${stationLabel(homeName)}, 약 ${best.rideMin}분. 막차 시각은 서울교통공사 시간표, 경로와 소요 시간은 대표 경로로 계산했습니다.` : hub.station ? `${stationLabel(best.station.name)} ${best.route} → ${hub.station}역 약 ${best.rideMin}분, 내려서 타는 곳까지 ${hub.board}분으로 계산했습니다. 차 시각은 직접 넣은 값입니다.` : "가게에서 정류장까지 걸어서 5분, 기다리는 시간 10분으로 계산했습니다. 버스 시각은 직접 넣은 값입니다."}</More>
            </>
          )}
          </details>
        </section>
      )}

      {home && now && dday(ev.date,now)===0 && <LiveTrains station={boardName ?? stations[0].name} line={legs?.[0]?.line} toward={legs?.[0]?.stops[1]} className="mt-6" />}
      </div>
      {/* PC에서는 오른쪽 칸 */}
      <div className="min-w-0 lg:[&>section:first-child]:mt-0">
      {!home && !err && (!transit || (mode!=="subway" && !dep)) && !q.trim() && <p className="py-3 text-sm text-ink-2">{mode==="subway"?"막차 기준으로 계산 중":"타는 곳과 출발 시각을 골라 주세요."}</p>}
      {home && (
        <Section icon="shop" title={`시간이 맞는 가게 ${allFit.length}곳`} right={<Tag tone="demo">가상 상점</Tag>}>
          {allFit.length>0 && <div className="choice-tabs mb-3">
            {([true,false] as const).map(value=><button key={String(value)} type="button" disabled={!(value?openN:waitingN)} aria-pressed={confirmedOnly===value} onClick={()=>{clearFilters();setGroup(value);}}>{value?"영업 확정":"연장 모집 중"} {value?openN:waitingN}</button>)}
          </div>}
          {!confirmedOnly && waitingN>0 && <p className="notice">아직 연장 전이에요. 출발 전 확정 표시를 확인하세요.</p>}
          {legs && bestOpt && <p className="mb-2 text-[13px] leading-5 text-ink-2"><b className="text-ink">{dest}까지</b> · {legs[0].stops[0]}역까지 걸어서 <b className="num text-ink">{toBoard(bestOpt.boarding)}분</b> · {bestOpt.route} <b className="num text-ink">{bestOpt.rideMin}분</b> · 지도의 노선 색 선</p>}
          {shown.length > 0 && <ForecastMap areas={[]} heat={heat} path={path} pathLegs={pathLegs} xfers={xfers} stops={stops} venue={{ ...VENUE_POS[ev.venue], name: ev.venue }} pins={mapPins.map((p) => ({ lat: p.r.shop.lat, lng: p.r.shop.lng, label: p.r.shop.name+" · "+p.r.shop.dongName+" · "+p.plan.stayMin+"분", id: p.r.shop.id, icon: FOOD[p.r.shop.category] }))} onPin={showShop} className="h-80" />}
          {shown.length > 0 && (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-2">
              <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-full border-2 border-white bg-navy shadow-[0_0_0_1px_rgba(2,32,71,.25)]" aria-hidden />공연장(지금 위치)</span>
              <span className="flex items-center gap-1.5"><i className="text-[14px] not-italic leading-none" aria-hidden>🍚</i>참여 가게(누르면 가게 정보으로)</span>
              {heat && <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-4 rounded-full bg-[rgba(124,92,214,0.45)]" aria-hidden />실제 식당이 몰린 자리</span>}
              {legs && legs.length > 0 && <span className="flex items-center gap-1.5">{[...new Set(legs.map((l) => l.line))].map((l) => <span key={l} className="flex items-center gap-1"><i className="inline-block h-1.5 w-5 rounded-full" style={{ background: lineColor(l) }} aria-hidden /><b className="num">{l}호선</b></span>)}내 귀가 경로</span>}
              {xfers.length > 0 && <span className="flex items-center gap-1.5"><svg width="14" height="14" viewBox="-11 -11 22 22" aria-hidden><circle r="10.5" fill="#fff" /><path d="M-8 0A8 8 0 0 1 8 0A4 4 0 0 1 0 0A4 4 0 0 0 -8 0Z" fill={xfers[0].colors[0]} /><path d="M8 0A8 8 0 0 1 -8 0A4 4 0 0 1 0 0A4 4 0 0 0 8 0Z" fill={xfers[0].colors[1]} /><circle r="10" fill="none" stroke="#191f28" strokeWidth="1" /></svg>환승역</span>}
            </p>
          )}
          <div className="mb-4" />
          {allFit.length>0 && guide && !focus && !active && <p className="notice">등록한 가게는 지금 경로와 시간이 맞지 않아요. 다른 가게를 확인하세요.</p>}
          {active && focus && !shown.includes(focus) && <button type="button" className="subaction mb-2" onClick={clearFilters}>내가 고른 {focus.r.shop.name} 보기 →</button>}
          {ok.length === 0 && (
            <div className="card p-5">
              <p className="text-[16px] font-extrabold leading-7">{byEncore ? "앵콜까지 보면 들를 시간이 없습니다" : "이 시간 안에 들를 수 있는 가게가 없습니다"}</p>
              {byEncore && <button type="button" className="btn btn-ghost mt-3 w-full" onClick={() => setByEncore(false)}>{ev0.endAssumed ? "추정" : "공식"} 종료 기준으로 보기</button>}
            </div>
          )}
          {ok.length > 0 && !active && <div className="mb-3 flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-2 text-[15px] font-extrabold"><Icon name="crowd" size={32} />몇 명이서 가세요?</span>
            <div className="flex flex-1 justify-end gap-1.5">{[1, 2, 3, 4].map((k) => <button key={k} type="button" aria-label={k+"명"} aria-pressed={party === k} className="chip min-h-[44px] w-12 px-0" onClick={() => setParty(k)}>{k}</button>)}</div>
          </div>}
          {orphans.length > 0 && (
            <ul className="mb-3 space-y-2">
              {orphans.map((s) => { const sh = shops.find((x) => x.id === s.shopId); return (
                <li key={s.id} className="flex items-center justify-between gap-3 rounded-2xl border-2 border-navy p-4">
                  <span className="text-[14px] leading-6"><b className="text-[15px]">{sh?.name ?? "고른 가게"}</b><br />{agg.rows.find(r=>r.shop.id===s.shopId)?.closed?"영업을 마쳤어요. 선택을 취소하고 다른 가게를 골라 주세요.":"현재 경로나 주문 마감과 시간이 맞지 않아요."}</span>
                  <button type="button" className="btn btn-ghost shrink-0" onClick={() => actions.cancel(s.id)}>취소</button>
                </li>
              ); })}
            </ul>
          )}
          {wayN > 0 && nearN > 0 && (
            <div className="mb-3 grid grid-cols-2 gap-2">
              {([["way", "집 가는 길", wayN, "지하철로 지나가는 역"], ["near", `${WP} 근처`, nearN, "걸어서"]] as const).map(([k, l, c, s]) => (
                <button key={k} type="button" aria-pressed={side === k} onClick={() => { setWhere(k); setTheme("all"); setMore(false); }} className={`rounded-2xl bg-night-3 px-3 py-2.5 text-left aria-pressed:ring-2 ${k === "way" ? "aria-pressed:bg-mint-tint aria-pressed:ring-mint" : "aria-pressed:bg-tint aria-pressed:ring-navy"}`}>
                  <span className="block text-[15px] font-extrabold">{l} <span className={`num ${k === "way" ? "text-mint" : "text-navy"}`}>{c}곳</span></span>
                  <span className="block text-[12px] text-ink-3">{s}</span>
                </button>
              ))}
            </div>
          )}
          {themes.length>1 && <details className="fold mb-3"><summary>음식별로 보기 · {picked?.key??"전체"}</summary>
            <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto pt-3 px-1 pb-1">
              <button type="button" aria-pressed={!picked} onClick={() => setTheme("all")} className="group flex min-w-[66px] px-1 shrink-0 flex-col items-center gap-1">
                <span className="flex h-[56px] w-[56px] items-center justify-center rounded-full bg-night-3 text-[13px] font-extrabold text-ink-2 ring-navy group-aria-pressed:bg-tint group-aria-pressed:text-navy group-aria-pressed:ring-2">전체</span>
                <span className="text-[12px] font-bold text-ink-2 group-aria-pressed:text-navy">{sideOk.length}곳</span>
              </button>
              {themes.map((x) => (
                <button key={x.key} type="button" aria-pressed={picked?.key === x.key} onClick={() => setTheme(x.key)} className="group flex min-w-[66px] px-1 shrink-0 flex-col items-center gap-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/food/${x.img}.webp`} alt="" onError={(e) => { if (!e.currentTarget.src.endsWith("/food/hansik.webp")) e.currentTarget.src = "/food/hansik.webp"; }} className="h-[56px] w-[56px] rounded-full object-cover ring-navy ring-offset-2 group-aria-pressed:ring-2" />
                  <span className="whitespace-nowrap text-[12px] font-bold text-ink-2 group-aria-pressed:text-navy">{x.key} <span className="num font-medium text-ink-3">{x.n}</span></span>
                </button>
              ))}
            </div>
          </details>}
          <ul className="mt-3 space-y-3">
            {(more || picked ? shown : shown.slice(0, 1)).map(({ r, plan, fits }) => {
              const fallback = `/food/${themeOf(r.shop.category)?.img ?? "hansik"}.webp`;
              const thumb = r.photo ?? `/food/${r.shop.photo ?? themeOf(r.shop.category)?.img ?? "hansik"}.webp`;
              const via = r.shop.via;
              const sel = mine.find((s) => s.shopId === r.shop.id && (s.visitedAt || fits.some((o) => o.type === s.mode)));
              return (
                <li key={r.shop.id} id={`shop-${r.shop.id}`} className={`card scroll-mt-24 p-4 ${sel ? "border-2 border-navy" : ""}`}>
                  <div className="flex gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <span className="relative h-[80px] shrink-0 self-start"><img src={thumb} alt="" onError={(e) => { const el = e.currentTarget; if (el.dataset.fb === "2") return; el.src = el.dataset.fb ? "/food/hansik.webp" : fallback; el.dataset.fb = el.dataset.fb ? "2" : "1"; }} className="h-[80px] w-[80px] rounded-2xl object-cover" />{(!r.photo || r.photoExample) && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] font-semibold text-white">예시 사진</span>}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-[16px] font-extrabold leading-6">{r.shop.name}{r.local && <span className="ml-1.5 align-middle"><Tag tone="amber">직접 등록</Tag></span>}</p>
                        <p className="shrink-0 text-right leading-none"><span className="num text-[22px] font-extrabold">{plan.stayMin}</span><span className="text-[13px] font-bold">분</span><br /><span className="text-[11px] text-ink-3">{r.confirmed ? "머물 수 있음" : "연장되면"}</span></p>
                      </div>
                      {via
                        ? <p className="text-[13px] leading-5 text-ink-2">{r.shop.category} · {via.board}역에서 지하철 <b className="num text-ink">{via.rideMin}분</b> · {via.station}역 걸어서 <b className="num text-ink">{r.shop.walkMinToStation}분</b></p>
                        : <p className="text-[13px] leading-5 text-ink-2">{r.shop.category} {` · 걸어서 ${WP} `}<b className="num text-ink">{r.shop.walkMinFromVenue}분</b> · {r.shop.nearStation}역 <b className="num text-ink">{r.shop.walkMinToStation}분</b>{r.shop.nearBus ? <> · 버스 <b className="num text-ink">{r.shop.nearBus.walkMin}분</b></> : null}</p>}
                      {r.mainMenu && <p className="text-[13px] leading-5 text-ink-2"><b className="text-ink">{r.mainMenu}</b>{r.price && <span className="num"> {r.price}</span>}</p>}
                      <p className="text-[13px] mt-1 font-semibold">{r.confirmed?<>영업 확정 · 마감 {fmtMin(plan.closeMin)}</>:<>평소 마감 {fmtMin(toMin(r.shop.closesAt))} · 연장 시 {fmtMin(plan.closeMin)}</>}</p>
                    </div>
                  </div>
                  {r.lastOrderLead!==undefined && <p className="mt-2 text-[13px] font-semibold text-mint">마지막 주문 {fmtMin(plan.closeMin-r.lastOrderLead)}{r.confirmed?"":" · 연장되면"}</p>}
                  <div className="arrival-strip mt-3">
                    <div><span>도착 예상</span><b>{fmtMin(plan.arriveShop)}</b></div>
                    <div><span>가게 출발</span><b>{fmtMin(plan.leaveShop)}</b></div>
                    <div><span>{mode==="subway"?"막차 기준":"탑승 기한"}</span><b>{fmtMin(plan.lastDeparture)}</b></div>
                  </div>
                  {(r.specialMenu || r.ticketSet || via) && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[13px]">
                      {r.specialMenu && <span className="rounded-full bg-night-3 px-2.5 py-1 text-ink-2">그날만 <b className="text-ink">{tx(r.specialMenu)}</b></span>}
                      {r.ticketSet && <span className="rounded-full bg-pink-2 px-2.5 py-1 font-bold text-white">티켓 보여 주면 {tx(r.ticketSet)}</span>}
                      {via && <span className="rounded-full bg-night-3 px-2.5 py-1 text-ink-2">여기서 집까지 <b className="num text-ink">{plan.rideMin}분</b></span>}
                    </div>
                  )}
                  {r.minPeople > 0 && (
                    <div className="mt-3">
                      <div className="h-2.5 overflow-hidden rounded-full bg-night-3"><div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (r.preselect / r.minPeople) * 100)}%`, background: r.confirmed ? "#0c8f5a" : "#2468f2" }} /></div>
                      <p className="mt-1 text-[13px] font-bold">{r.confirmed?"영업 확정":r.waiting?"사장님 최종 확인 대기":r.need+"명 더 모이면 "+(r.manual?"사장님 최종 확인":"자동 확정")} · {r.preselect>r.minPeople?r.preselect+"명 선택 / 기준 "+r.minPeople+"명":r.preselect+"/"+r.minPeople+"명"}</p>
                    </div>
                  )}
                  {sel ? (
                    <div className="mt-4 rounded-2xl bg-night-3 p-4">
                      <p className="font-bold" role="status">{sel.visitedAt?"방문 확인 완료":(sel.people??1)+"명 · "+fmtMin(sel.arriveAt??plan.arriveShop)+" 도착 · 선주문 완료"}</p>
                      {sel.amount && <p className="num text-sm font-bold text-navy">{sel.pay} {won(sel.amount)} 결제 <span className="font-semibold text-ink-3">· 시연용</span></p>}
                      {!sel.visitedAt && (sel.leftAt
                        ? <p className="mt-2 rounded-xl bg-mint/15 px-3 py-2 text-[13px] font-bold text-mint" role="status">사장님께 출발을 알렸어요 · 지금 조리를 시작합니다</p>
                        : <><p className="text-[13px] text-ink-2">공연장을 나설 때 한 번만 눌러 주세요. 그때부터 조리해 도착하면 바로 나와요.</p>
                          {r.confirmed && <button type="button" className="btn btn-accent mt-2 w-full" onClick={() => actions.left(sel.id)}>공연 끝! 지금 나왔어요</button>}</>)}
                      {!sel.visitedAt && r.confirmed && <p className="text-sm">방문 코드 {sel.code} · 가게에서 QR을 찍고 ‘왔어요’를 누르세요.</p>}
                      {!sel.visitedAt && !r.confirmed && <p className="text-sm">영업 확정 후 방문할 수 있어요.</p>}
                      {sel.visitedAt && <Link className="subaction" href="/report" onClick={()=>actions.set({eventId:ev.id,shopId:r.shop.id})}>방문 실적 보기 →</Link>}
                      {!sel.visitedAt && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {r.confirmed ? <Link href={`/visit?s=${r.shop.id}&e=${ev.id}`} className="btn btn-primary">QR 찍은 화면 보기</Link> : r.waiting && <Link className="subaction" href="/merchant#done">사장님 최종 확인 →</Link>}
                          <button type="button" className="btn btn-ghost bg-night-2" onClick={() => actions.cancel(sel.id)}>취소</button>
                        </div>
                      )}
                    </div>
                  ) : st.visits.some(v=>v.eventId===ev.id && v.shopId===r.shop.id) ? <p className="notice">이미 방문한 가게예요.</p> : active ? <p className="notice">기존 선택을 취소하면 다시 고를 수 있어요.</p> : (
                    <>
                    <div className="mt-3 rounded-2xl bg-night-3 p-3">
                      <p className="flex items-baseline justify-between text-[13px] font-bold"><span>미리 주문 · {party}명 <span className="font-semibold text-ink-3">시연용</span></span><span className="num text-[16px] font-extrabold">{won(party*BASE.spend)}</span></p>
                      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="결제 수단">{PAYS.map(x=><button key={x} type="button" aria-pressed={pay===x} onClick={()=>setPay(x)} className="chip min-h-[36px] gap-1.5 px-3 text-[13px] aria-[pressed=false]:!bg-night-2"><PayIcon name={x} />{x}</button>)}</div>
                      <ul className="mt-2.5 space-y-1 text-[13px] font-semibold leading-5">
                        <li><span className="text-mint">✓</span> {fmtMin(plan.arriveShop)} 도착하면 바로 나와요</li>
                        <li><span className="text-mint">✓</span> 공연이 늦게 끝나도 돈은 그대로 · 포장이나 금액권으로</li>
                      </ul>
                      <PreorderRules className="mt-2" />
                    </div>
                    <div className="mt-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${fits.length}, minmax(0, 1fr))` }}>
                      {fits.map((o, i) => <button key={o.type} type="button" aria-label={(o.type==="포장"?"포장해 가기":"먹고 가기")+" · "+r.shop.name+" · "+party+"명"} className={`btn ${i === 0 ? "btn-accent" : "btn-ghost"}`} onClick={() => {clearFilters();actions.select({ eventId: ev.id, shopId: r.shop.id, home: homeName, mode: o.type, people: party, arriveAt: plan.arriveShop, pay, amount: party*BASE.spend });}}>{o.type === "포장" ? "포장 주문" : "먹고 가기 주문"}</button>)}
                    </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {!more && !picked && shown.length > 1 && <button type="button" className="btn btn-ghost mt-3 w-full" onClick={() => setMore(true)}>가게 {shown.length - 1}곳 더 보기</button>}
          {ok.length > 0 && shown.length === 0 && <p className="card p-5 text-[14px]">이쪽에는 지금 갈 수 있는 가게가 없습니다.</p>}
          {plans.length > allFit.length && <p className="mt-3 text-[13px] text-ink-3">막차·영업 시간이 맞지 않아 뺀 가게 {plans.length - allFit.length}곳</p>}
          {openN>0 && confirmedOnly && <details className="fold mt-4"><summary>취향에 맞는 영업 확정 가게 추천</summary>
          {ok.length > 0 && <AiPick key={[ev.id,homeName,party,end,dep,ok.map(p=>p.r.shop.id)].join("-")} eventId={ev.id} home={homeName} party={party} onShow={showShop}
            cands={ok.map(({ r, plan }) => { const v = r.shop.via; return { id: r.shop.id, name: r.shop.name, stay: Math.floor(plan.stayMin), route: v ? `${v.board}역 → 지하철 ${v.rideMin}분 → ${v.station}역 → 걸어서 ${r.shop.walkMinToStation}분 · 먹고 집까지 ${plan.rideMin}분` : `${WP} → 걸어서 ${r.shop.walkMinFromVenue}분 · 먹고 집까지 ${plan.rideMin}분` }; })} />}
          </details>}
          {side === "way" && wayN > 0 && (
            <div className="mb-3 flex items-center gap-3 rounded-2xl bg-mint-tint px-3.5 py-2.5 text-mint">
              {wayDir && <DirFriend dir={wayDir} h={54} />}
              <p className="text-[13px] leading-5"><b className="block text-[15px]">{wayDir ? `${wayDir}쪽 귀갓길 · ` : ""}{wayStations.slice(0, 4).join("·")}역</b>{`${WP} 에서 집에 가는 길에 들를 수 있어요.`}</p>
            </div>
          )}
          {eats && ok.length > 0 && <EatsStrip className="mb-3" eats={eats} info={stopInfo} title={side === "way" ? "어느 역에서 내릴까" : "어디에 식당이 몰려 있나"} ids={side === "way" ? midNames.map((s) => `mid:${s}`) : [ev.venue === "KSPO DOME" ? "near" : `near:${ev.venue}`, ...midNames.map((s) => `mid:${s}`)]} />}
        </Section>
      )}
      </div>
      {qr && <div className="lg:col-span-2"><DemoSteps at={3} next={`/visit?s=${qr.shopId}&e=${ev.id}`} /></div>}
    </div>
  );
}
