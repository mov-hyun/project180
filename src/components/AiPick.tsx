"use client";
import { useState } from "react";
import { Hechi } from "./ui";

export type AiCand = { id: string; name: string; stay: number; route: string };
type Res = { source: "ai" | "rule"; route: string; picks: { id: string; reason: string; crowd: "한산" | "보통" | "붐빔" | "미확인" }[] };
const AGES: [string, string][] = [["10", "10대"], ["20", "20대"], ["30", "30대"], ["40", "40대"], ["50", "50대+"]];
const WANTS: [string, string][] = [["meal", "든든한 식사"], ["light", "가볍게"], ["drink", "한잔"], ["sweet", "달달한 것"], ["any", "아무거나"]];
const CROWD = { 미확인:"bg-night-3 text-ink-2", 한산: "bg-mint-tint text-mint", 보통: "bg-night-3 text-ink-2", 붐빔: "bg-pink-tint text-pink-2" };
const chip = "min-h-[40px] rounded-xl bg-white/10 px-3 text-[13px] font-semibold text-white/80 aria-pressed:bg-white aria-pressed:font-extrabold aria-pressed:text-deep";

/** 관객 화면의 AI 추천: 나이대와 먹고 싶은 것을 고르면 귀갓길·예상 혼잡·머물 수 있는 시간을 함께 보고 세 곳을 골라 준다 */
export default function AiPick({ eventId, home, party, cands, onShow }: { eventId: string; home: string; party: number; cands: AiCand[]; onShow: (id: string) => void }) {
  const [age, setAge] = useState("20");
  const [want, setWant] = useState("meal");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState(false);
  const ask = async () => {
    setBusy(true); setErr(false);
    try {
      const r = await fetch("/api/recommend", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventId, home, party, age, want, cands: cands.map((c) => ({ id: c.id, stay: c.stay })) }) });
      if (!r.ok) throw new Error();
      setRes((await r.json()) as Res);
    } catch { setErr(true); } finally { setBusy(false); }
  };
  const by = new Map(cands.map((c) => [c.id, c]));
  const picks = (res?.picks ?? []).filter((p) => by.has(p.id));
  return (
    <div className="mb-4 rounded-3xl bg-deep p-4 text-white">
      <div className="flex items-center gap-3">
        <Hechi pose="look" h={56} />
        <p className="text-[16px] font-extrabold leading-5">AI 추천<span className="mt-0.5 block text-[12px] font-semibold text-white/65">귀갓길과 취향 기준 · 혼잡은 동네 이동 추정치예요</span></p>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="나이대">{AGES.map(([k, l]) => <button key={k} type="button" disabled={busy} aria-pressed={age === k} onClick={() => { setAge(k); if(k==="10"&&want==="drink") setWant("meal"); setRes(null); }} className={chip}>{l}</button>)}</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="먹고 싶은 것">{WANTS.filter(([k])=>age!=="10"||k!=="drink").map(([k, l]) => <button key={k} type="button" disabled={busy} aria-pressed={want === k} onClick={() => { setWant(k); setRes(null); }} className={chip}>{l}</button>)}</div>
      {!res && <button type="button" disabled={busy || cands.length === 0} onClick={ask} className="mt-3 min-h-[48px] w-full rounded-2xl bg-lamp text-[15px] font-extrabold text-deep disabled:opacity-60">{busy ? "고르는 중…" : `${party}명이 갈 곳 추천받기`}</button>}
      {err && <p className="mt-2 text-[13px] text-white/80">추천을 불러오지 못했습니다. 다시 눌러 주세요.</p>}
      {res && (
        <div className="mt-3" role="status">
          {!picks.length && <p>조건에 맞는 후보가 없어요. 다른 메뉴를 골라 보세요.</p>}
          {res.route && <p className="mb-2 rounded-2xl bg-white/10 px-3.5 py-2.5 text-[14px] font-bold leading-5">{res.route}</p>}
          <ol className="space-y-2">
            {picks.map((p, i) => { const c = by.get(p.id)!; return (
              <li key={p.id} className="rounded-2xl bg-night-2 p-3 text-ink">
                <p className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy text-[13px] font-extrabold text-white">{i + 1}</span>
                  <b className="min-w-0 flex-1 truncate text-[15px] font-extrabold">{c.name}</b>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${CROWD[p.crowd]}`}>{p.crowd}</span>
                  <span className="num text-[15px] font-extrabold text-navy">{c.stay}분</span>
                </p>
                <p className="mt-1.5 text-[13px] leading-5 text-ink-2">{p.reason}</p>
                <p className="num mt-1 text-[12px] leading-5 text-ink-3">{c.route}</p>
                <button type="button" onClick={() => onShow(p.id)} className="mt-2 min-h-[40px] w-full rounded-xl bg-night-3 text-[13px] font-bold text-ink">이 가게 보기</button>
              </li>
            ); })}
          </ol>
          <p className="mt-2 text-[11px] leading-4 text-white/55">{res.source === "ai" ? "AI가 후보 가게 안에서 고른 결과입니다 · 혼잡은 그 동네 도착 예보 기준" : "점수표로 고른 결과입니다(AI 연결 없음) · 혼잡은 그 동네 도착 예보 기준"}</p>
          <button type="button" onClick={() => setRes(null)} className="mt-1 min-h-[36px] text-[13px] font-bold text-lamp">조건 바꿔 다시 받기</button>
        </div>
      )}
    </div>
  );
}
