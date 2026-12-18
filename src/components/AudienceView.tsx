"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Ev, Home, Shop, Station, Transit } from "@/lib/types";
import { budgetMin, dowKey, endMin, fmtMin, fmtMult, kClock, kDate, planFor, toMin, type StayPlan } from "@/lib/calc";
import { aggregate, arriveAt } from "@/lib/agg";
import { useEvent, VENUE_POS } from "@/lib/event";
import { actions, useStore } from "@/lib/store";
import EventPicker from "./EventPicker";
import DemoSteps from "./DemoSteps";
import { Hechi, Icon, Section, Tag } from "./ui";

const ForecastMap = dynamic(() => import("./ForecastMap"), { ssr: false, loading: () => <div className="h-56 animate-pulse rounded-[22px] bg-night-3" /> });
const QUICK = ["강남", "홍대입구", "노원", "서울역", "사당", "천호", "고속터미널", "김포공항"];
const DOW_LABEL = { weekday: "평일", saturday: "토요일", holiday: "일요일·공휴일" } as const;

type Mode = "subway" | "train" | "express" | "bus";
const MODES: [Mode, string][] = [["subway", "지하철"], ["train", "KTX·SRT"], ["express", "고속·시외버스"], ["bus", "시내·광역버스"]];
/** station: 지하철로 갈아타러 가는 역(없으면 가게에서 걸어감) · board: 역에 내려 타는 곳까지 가서 기다리는 여유(분) */
const MODE_ICON: Record<Mode, string> = { subway: "last-train", train: "ktx", express: "express-bus", bus: "city-bus" };
type Hub = { id: string; label: string; station?: string; board: number };
const HUBS: Record<Exclude<Mode, "subway">, Hub[]> = {
  train: [{ id: "suseo", label: "수서역", station: "수서", board: 15 }, { id: "seoul", label: "서울역", station: "서울역", board: 15 }, { id: "yongsan", label: "용산역", station: "용산", board: 15 }, { id: "cheongnyangni", label: "청량리역", station: "청량리", board: 15 }, { id: "yeongdeungpo", label: "영등포역", station: "영등포", board: 15 }],
  express: [{ id: "dongseoul", label: "동서울터미널", station: "강변", board: 15 }, { id: "gosok", label: "서울고속버스터미널", station: "고속터미널", board: 15 }, { id: "nambu", label: "남부터미널", station: "남부터미널", board: 15 }],
  bus: [{ id: "near", label: "가게 근처 정류장", board: 0 }, { id: "jamsil", label: "잠실광역환승센터", station: "잠실", board: 10 }, { id: "gangnam", label: "강남역 정류장", station: "강남", board: 10 }, { id: "sadang", label: "사당역 정류장", station: "사당", board: 10 }],
};
const HELP: Record<Exclude<Mode, "subway">, string> = { train: "예매한 열차의 출발 시각", express: "예매한 버스의 출발 시각", bus: "버스 앱에서 본 탈 버스(막차) 시각" };
const raw = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
/** 타는 곳·차 시각 → 막차 역산에 쓰는 형식. 지하철로 이동하는 구간은 그날 지하철 막차도 넘지 않게 한다 */
function viaHome(transit: Transit, hub: Hub, dep: number, dk: "weekday" | "saturday" | "holiday"): Home | undefined {
  const all = (m: number) => ({ weekday: raw(m), saturday: raw(m), holiday: raw(m) });
  if (!hub.station) return { station: hub.label, lines: [], options: [{ boarding: transit.boardingStations[0].id, lastDeparture: all(dep), rideMin: 0, route: "걸어서", transfers: 0, exact: true, walkMin: 5 }] };
  const h = transit.homes.find((x) => x.station === hub.station);
  if (!h) return undefined;
  return { station: hub.label, lines: h.lines, options: h.options.map((o) => ({ ...o, lastDeparture: all(Math.min(toMin(o.lastDeparture[dk]), dep - hub.board - o.rideMin)) })) };
}

export default function AudienceView({ events, shops, stations, crowd }: { events: Ev[]; shops: Shop[]; stations: Station[]; crowd: Record<string, number[]> }) {
  const { ev, now, setEvent } = useEvent(events, { kspoOnly: true, upcomingOnly: true });
  const st = useStore();
  const [transit, setTransit] = useState<Transit | null>(null);
  const [err, setErr] = useState(false);
  const [q, setQ] = useState("");
  const [more, setMore] = useState(false);
  const [party, setParty] = useState(2);
  useEffect(() => { fetch("/data/transit.json").then((r) => r.json()).then(setTransit).catch(() => setErr(true)); }, []);
  const mode: Mode = st.via?.mode ?? "subway";
  const hubs = mode === "subway" ? [] : HUBS[mode];
  const hub = hubs.find((h) => h.id === st.via?.hub) ?? hubs[0];
  const dep = st.via?.dep;
  const homeName = mode === "subway" ? st.home ?? "" : hub.label;
  const dk = dowKey(ev);
  const home: Home | undefined = !transit ? undefined : mode === "subway" ? transit.homes.find((h) => h.station === homeName) : dep ? viaHome(transit, hub, dep, dk) : undefined;
  const agg = aggregate(ev, shops, st, now ?? new Date(ev.date));
  const end = endMin(ev);
  const budget = home ? budgetMin(ev, home) : null;

  const plans = useMemo(() => {
    if (!home) return [];
    return agg.rows.filter((r) => r.registered).map((r) => {
      const plan = planFor(ev, r.shop, home, stations, r.extendedUntil ?? r.shop.closesAt);
      const opts: Shop["stayOptions"] = [...r.shop.stayOptions.filter((o) => o.type !== "포장"), ...(r.takeoutQty ? [{ type: "포장" as const, minutes: 10 }] : [])];
      return plan ? { r, plan, fits: opts.filter((o) => o.minutes <= plan.stayMin) } : null;
    }).filter((x): x is { r: (typeof agg.rows)[number]; plan: StayPlan; fits: Shop["stayOptions"] } => !!x).sort((a, b) => Number(b.r.local) - Number(a.r.local) || b.plan.stayMin - a.plan.stayMin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, st.home, hub?.id, dep, transit, ev.id, st.regs, st.sels]);
  const ok = plans.filter((p) => p.fits.length > 0);
  const mine = st.sels.filter((s) => s.eventId === ev.id);
  // 시간표 기준 가게: 내가 고른 가게가 있으면 그 가게, 없으면 가장 오래 머물 수 있는 가게
  const ref = ok.find((p) => mine.some((s) => s.shopId === p.r.shop.id && !s.visitedAt)) ?? ok.find((p) => p.r.confirmed) ?? ok[0];
  const lastDep = plans.length ? Math.max(...plans.map((p) => p.plan.lastDeparture)) : null;
  const gone = lastDep !== null && lastDep < end;
  const best = ref?.plan;
  const anyPlan = plans[0]?.plan;
  const orphans = mine.filter((s) => !s.visitedAt && !ok.some((p) => p.r.shop.id === s.shopId && p.fits.some((o) => o.type === s.mode)));
  const matches = transit && q.trim() ? transit.homes.filter((h) => h.station.includes(q.trim())).slice(0, 8) : [];

  return (
    <div className="mx-auto max-w-xl">
      <div className="flex items-center gap-3">
        <Hechi pose="run" h={92} />
        <div><h1 className="text-[22px] font-black leading-8 tracking-tight">공연 끝나고,<br />막차 전에 어디 들를까요?</h1></div>
      </div>
      <p className="mt-2 text-[15px] text-ink-2">집에 어떻게 가는지만 알려 주세요. 머물 수 있는 시간과 그 안에 갈 수 있는 가게를 알려 드립니다.</p>
      <div className="mt-5"><EventPicker events={events} current={ev} now={now} onPick={setEvent} allowPast={false} kspoOnly /></div>

      <div className="mt-4">
        <p className="label">무엇을 타고 가세요?</p>
        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MODES.map(([m, l]) => <button key={m} type="button" aria-pressed={mode === m} className="flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl bg-night-3 px-1 py-2 text-[13px] font-bold text-ink-2 aria-pressed:bg-tint aria-pressed:text-navy aria-pressed:ring-2 aria-pressed:ring-navy" onClick={() => actions.set({ via: m === "subway" ? undefined : { mode: m, hub: HUBS[m][0].id } })}><Icon name={MODE_ICON[m]} size={40} />{l}</button>)}
        </div>
      </div>

      {mode !== "subway" && (
        <div className="mt-4">
          <p className="label">어디서 타세요?</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {hubs.map((h) => <button key={h.id} type="button" aria-pressed={hub.id === h.id} className="chip min-h-[44px] px-3.5 text-[14px]" onClick={() => actions.set({ via: { mode, hub: h.id, dep } })}>{h.label}</button>)}
          </div>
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
        <input id="home" className="field mt-1.5" placeholder="역 이름 (지하철 1~9호선)" value={q} onChange={(e) => setQ(e.target.value)} />
        {matches.length > 0 && (
          <ul className="card mt-2 divide-y divide-line overflow-hidden">
            {matches.map((h) => <li key={h.station}><button type="button" className="flex min-h-[52px] w-full items-center justify-between px-4 text-left" onClick={() => { actions.set({ home: h.station }); setQ(""); }}><span className="text-[15px] font-bold">{h.station}</span><span className="text-[13px] text-ink-3">{h.lines.join("·")}호선</span></button></li>)}
          </ul>
        )}
        {q.trim() && transit && matches.length === 0 && <p className="mt-2 text-[14px] text-ink-3">아직 계산할 수 없는 역입니다. 지하철 1~9호선 역 이름으로 찾아 주세요.</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {QUICK.map((n) => <button key={n} type="button" aria-pressed={homeName === n} onClick={() => actions.set({ home: n })} className="chip min-h-[44px] px-3.5 text-[14px]">{n}</button>)}
        </div>
        {err && <p className="mt-3 rounded-2xl bg-[#fdecec] p-4 text-[14px] text-warn">막차 자료를 불러오지 못했습니다. 새로고침해 주세요.</p>}
      </div>}
      {mode !== "subway" && err && <p className="mt-3 rounded-2xl bg-[#fdecec] p-4 text-[14px] text-warn">교통 자료를 불러오지 못했습니다. 새로고침해 주세요.</p>}

      {mode === "subway" && homeName && transit && !home && <p className="card mt-5 p-5">‘{homeName}’역은 아직 막차 계산을 지원하지 않습니다.</p>}

      {home && budget !== null && (
        <section className="rise mt-6 rounded-[28px] bg-deep p-6 text-white">
          <p className="text-[14px] font-bold text-white">{mode === "subway" ? `${homeName}역까지 · ${kDate(ev.date, ev.weekday)} ${DOW_LABEL[dk]} 막차 기준` : `${hub.label} · ${kClock(dep!)} 차 기준`}</p>
          {budget >= 15 ? (
            <h2 className="mt-2 text-[19px] font-extrabold leading-tight">공연 끝나고 <span className="num text-[42px] font-black leading-none lampmark">{Math.floor(budget / 5) * 5}</span>분 여유</h2>
          ) : !gone ? <h2 className="mt-2 text-[22px] font-black">오늘은 바로 귀가를 권합니다</h2>
            : <h2 className="mt-2 text-[20px] font-black leading-8">{mode === "subway" ? `공연이 끝나면 ${homeName}역 막차는 이미 떠납니다` : `${kClock(dep!)} 차는 공연이 끝난 뒤에 타기 어렵습니다`}</h2>}
          {budget < 15 && mode !== "subway" && <p className="mt-2 text-[15px] leading-7 text-white/85">공연은 {kClock(end)}쯤 끝납니다. {hub.station && anyPlan ? `${anyPlan.station.name}역에서 ${hub.label}까지 지하철로 약 ${anyPlan.rideMin}분, 타는 곳까지 ${hub.board}분을 잡았습니다. ` : ""}{gone ? "더 늦은 차가 있는지 확인하세요." : "가게에 들르지 말고 바로 가세요."}</p>}
          {budget < 15 && mode === "subway" && anyPlan && <p className="mt-2 text-[15px] leading-7 text-white/85">{anyPlan.station.name}역 막차는 <b className="text-white">{kClock(anyPlan.lastDeparture)}</b>, 공연은 {kClock(end)}쯤 끝납니다. {gone ? "버스나 다른 교통편을 미리 확인하세요." : "가게에 들르지 말고 바로 역으로 가세요."}</p>}
          {crowd[ev.id] && budget >= 15 && (
            <p className="mt-3 rounded-2xl bg-white/10 p-4 text-[14px] leading-6 text-white/90">공연이 끝난 뒤 두 시간 동안 공연장을 떠나는 이동은 <b className="text-white">평소의 {fmtMult(crowd[ev.id][0])}, {fmtMult(crowd[ev.id][1])}</b>입니다. 세 번째 시간에는 {fmtMult(crowd[ev.id][2])}로 줄어듭니다. 붐비는 시간을 골목에서 보내세요. <span className="text-white/60">2024년 KSPO DOME 공연 평균</span></p>
          )}
          {best && (
            <>
              <ol className="mt-5 space-y-0">
                {([[kClock(end), `공연 끝${ev.endAssumed ? "(추정)" : ""}`], [kClock(end + 15), "공연장 빠져나옴"], [kClock(best.leaveShop), `${ref!.r.shop.name}에서 일어날 시간${ref!.r.confirmed ? "" : "(연장되면)"}`], ...(mode === "subway" ? [[kClock(best.lastDeparture), `${best.station.name}역 막차`]] : hub.station ? [[kClock(best.lastDeparture), `${best.station.name}역에서 지하철 탑승`], [kClock(dep!), `${hub.label} 출발`]] : [[kClock(dep!), "정류장에서 버스 탑승"]])] as [string, string][]).map(([t, l], i, arr) => (
                  <li key={l} className="flex items-center gap-3">
                    <span className="flex flex-col items-center self-stretch"><i className={`mt-[9px] h-3 w-3 shrink-0 rounded-full ${i === arr.length - 1 ? "bg-lamp" : "bg-white/50"}`} />{i < arr.length - 1 && <i className="w-0.5 flex-1 bg-white/20" />}</span>
                    <span className="num w-[108px] py-1.5 text-[16px] font-black">{t}</span><span className="text-[15px] text-white/80">{l}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-[13px] leading-6 text-white/65">{mode === "subway" ? `${best.station.name}역 ${best.route} → ${homeName}역, 약 ${best.rideMin}분. 막차 시각은 서울교통공사 시간표, 경로와 소요 시간은 대표 경로로 계산했습니다.` : hub.station ? `${best.station.name}역 ${best.route} → ${hub.station}역 약 ${best.rideMin}분, 내려서 타는 곳까지 ${hub.board}분으로 계산했습니다. 차 시각은 직접 넣은 값입니다.` : "가게에서 정류장까지 걸어서 5분, 기다리는 시간 10분으로 계산했습니다. 버스 시각은 직접 넣은 값입니다."}</p>
            </>
          )}
        </section>
      )}

      {home && (
        <Section title={`지금 갈 수 있는 가게 ${ok.length}곳`} sub="그날 늦게까지 열겠다고 등록한 가게만 보여 드립니다" right={<Tag tone="demo">가상 상점</Tag>}>
          <div className="mb-3 flex items-center gap-3">
            <span className="flex items-center gap-2 text-[15px] font-extrabold"><Icon name="crowd" size={32} />몇 명이서 가세요?</span>
            <div className="flex flex-1 justify-end gap-1.5">{[1, 2, 3, 4].map((k) => <button key={k} type="button" aria-pressed={party === k} className="chip min-h-[44px] w-12 px-0" onClick={() => setParty(k)}>{k}</button>)}</div>
          </div>
          {orphans.length > 0 && (
            <ul className="mb-3 space-y-2">
              {orphans.map((s) => { const sh = shops.find((x) => x.id === s.shopId); return (
                <li key={s.id} className="flex items-center justify-between gap-3 rounded-2xl border-2 border-navy p-4">
                  <span className="text-[14px] leading-6"><b className="text-[15px]">{sh?.name ?? "고른 가게"}</b><br />{s.people ?? 1}명으로 골랐지만, 지금 고른 역으로는 시간이 맞지 않습니다.</span>
                  <button type="button" className="btn btn-ghost shrink-0" onClick={() => actions.cancel(s.id)}>취소</button>
                </li>
              ); })}
            </ul>
          )}
          {ok.length > 0 && <ForecastMap areas={[]} venue={{ ...VENUE_POS[ev.venue], name: ev.venue }} pins={ok.map((p) => ({ lat: p.r.shop.lat, lng: p.r.shop.lng, label: p.r.shop.name, id: p.r.shop.id }))} className="h-56" />}
          <ul className="mt-3 space-y-3">
            {(more ? ok : ok.slice(0, 5)).map(({ r, plan, fits }) => {
              const sel = mine.find((s) => s.shopId === r.shop.id && (s.visitedAt || fits.some((o) => o.type === s.mode)));
              return (
                <li key={r.shop.id} className={`card p-5 ${sel ? "border-2 border-navy" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      {r.local && <p className="mb-1"><Tag tone="amber">방금 등록한 가게</Tag></p>}
                      <p className="text-[17px] font-black leading-7">{r.shop.name}</p>
                      <p className="text-[14px] text-ink-2">{r.shop.category} · 공연장에서 걸어서 <b className="num text-ink">{r.shop.walkMinFromVenue}분</b> · {r.shop.nearStation}역 걸어서 <b className="num text-ink">{r.shop.walkMinToStation}분</b>{r.shop.nearBus ? <> · 버스 정류장 걸어서 <b className="num text-ink">{r.shop.nearBus.walkMin}분</b></> : null}</p>
                    </div>
                    <p className="shrink-0 text-right"><span className="num text-[25px] font-black leading-none">{plan.stayMin}</span><span className="text-[14px] font-bold">분</span><br /><span className="text-[12px] text-ink-3">{r.confirmed ? "머물 수 있음" : "연장되면 머물 수 있음"}</span></p>
                  </div>
                  <p className="mt-2 text-[14px] text-ink-2">{r.extendedUntil ? (r.confirmed ? <b className="text-ink">{kClock(toMin(r.extendedUntil))}까지 연장 영업</b> : <>평소 {kClock(toMin(r.shop.closesAt))}까지 · <b className="text-ink">인원이 모이면 {kClock(toMin(r.extendedUntil))}까지</b></>) : `${kClock(toMin(r.shop.closesAt))}까지 영업`}</p>
                  {(r.specialMenu || r.ticketSet || r.photo) && (
                    <div className="mt-3 flex items-center gap-3 rounded-2xl bg-night-3 p-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {r.photo && <span className="relative shrink-0"><img src={r.photo} alt="" className="h-[72px] w-[72px] rounded-xl object-cover" />{r.photoExample && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] font-semibold text-white">예시 사진</span>}</span>}
                      <div className="min-w-0 text-[14px] leading-6 text-ink-2">
                        {r.specialMenu && <p>그날만 <b className="text-ink">{r.specialMenu}</b></p>}
                        {r.ticketSet && <p>공연 티켓 보여 주면 <b className="text-navy">{r.ticketSet}</b></p>}
                      </div>
                    </div>
                  )}
                  {r.minPeople > 0 && (
                    <div className="mt-3">
                      <div className="h-2.5 overflow-hidden rounded-full bg-night-3"><div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (r.preselect / r.minPeople) * 100)}%`, background: r.confirmed ? "#0c8f5a" : "#2468f2" }} /></div>
                      <p className="mt-1 text-[13px] font-bold">{r.confirmed ? <span className="text-ok">연장영업 확정 · {r.preselect}명이 골랐습니다</span> : <span>{r.need}명 더 모이면 늦게까지 엽니다 <span className="font-medium text-ink-3">({r.preselect}/{r.minPeople}명)</span></span>}</p>
                    </div>
                  )}
                  {sel ? (
                    <div className="mt-4 rounded-2xl bg-night-3 p-4">
                      <p className="text-[14px] font-bold text-ink-2">{sel.visitedAt ? "방문 확인 완료" : `${sel.people ?? 1}명 · ${kClock(sel.arriveAt ?? plan.arriveShop)} 도착 예정으로 알렸습니다`}</p>
                      <p className="num mt-1 text-[25px] font-black tracking-[0.18em]">{sel.code}</p>
                      {!sel.visitedAt && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <Link href={`/visit?s=${r.shop.id}&e=${ev.id}`} className="btn btn-primary">가게 QR 찍기</Link>
                          <button type="button" className="btn btn-ghost bg-white" onClick={() => actions.cancel(sel.id)}>취소</button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${fits.length}, minmax(0, 1fr))` }}>
                      {fits.map((o, i) => <button key={o.type} type="button" className={`btn ${i === 0 ? "btn-accent" : "btn-ghost"}`} onClick={() => actions.select({ eventId: ev.id, shopId: r.shop.id, home: homeName, mode: o.type, people: party, arriveAt: arriveAt(ev, r.shop) })}>{o.type === "포장" ? "포장해 가기" : "먹고 가기"}</button>)}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {!more && ok.length > 5 && <button type="button" className="btn btn-ghost mt-3 w-full" onClick={() => setMore(true)}>가게 {ok.length - 5}곳 더 보기</button>}
          {ok.length === 0 && <p className="card p-5">이 시간 안에 들를 수 있는 가게가 없습니다. 다른 역이나 공연을 골라 보세요.</p>}
          {plans.length > ok.length && <p className="mt-3 text-[13px] text-ink-3">막차·영업 시간이 맞지 않아 뺀 가게 {plans.length - ok.length}곳</p>}
        </Section>
      )}
      <DemoSteps at={3} />
    </div>
  );
}
