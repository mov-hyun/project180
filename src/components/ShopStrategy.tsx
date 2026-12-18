"use client";
import { useState } from "react";
import { BASE, FEE, afterFee, economics, won, closingNet, type Assumptions } from "@/lib/strategy";
import { fmtMin } from "@/lib/calc";
import type { ShopAgg } from "@/lib/agg";
import { actions, type State, type Reg } from "@/lib/store";
import { PreorderRules } from "./Rules";

const fields: [keyof Assumptions, string, string, number, number][] = [
  ["extra","연장 비용 합계","원",0,10000000],
  ["spend","1인 주문 금액","원",1,1000000],
  ["margin","재료비 등 뺀 비율","%",1,100],
  ["turnout","선주문 손님 방문율","%",1,100],
  ["goal","비용 빼고 남길 금액","원",0,10000000],
];

export function ShopStrategy({model, onChange, people, onApply}:{
  model: Assumptions; onChange: (v: Assumptions) => void; people: number; onApply: (n:number) => void;
}) {
  const [open, setOpen] = useState(false);
  const result = economics(afterFee(model), people);
  const signed = (x: number) => (x > 0 ? "+" : "") + won(x);
  return <section className="strategy">
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-bold text-[15px]">몇 명이 선주문하면 열까요?</h2>
      <button type="button" aria-expanded={open} className="subaction" onClick={()=>setOpen(!open)}>{open?"접기":"비용 변경"}</button>
    </div>
    {open && <div className="mt-3 grid gap-2">
      {fields.map(([key,title,unit,min,max])=><label key={key} className="money-field">
        <span>{title}</span><input type="number" inputMode="numeric" min={min} max={max} required
        value={Number.isNaN(model[key])?"":model[key]} onChange={e=>onChange({...model,[key]:e.target.valueAsNumber})}/><span>{unit}</span>
      </label>)}
      <p className="text-[13px] text-ink-2">연장 비용은 평소보다 더 드는 인건비·공과금 등입니다. 객단가에서 재료·포장비를 뺀 비율을 입력하세요.</p>
      <button type="button" className="subaction justify-self-start" onClick={()=>onChange({...BASE})}>예시값 복원</button>
    </div>}
    {result ? <>
      <div className="mt-3 grid grid-cols-2 gap-2" aria-live="polite">
        <div><p>연장 비용 회수</p><b className="text-2xl text-navy">선주문 {result.minimum}명</b></div>
        <div><p>{people}명이면 남는 돈</p><b className={result.net<0?"text-xl text-pink-2":"text-xl text-mint"}>{signed(result.net)}</b></div>
      </div>
      <p className="mt-2 text-[13px] text-ink-2">연장 비용 {won(model.extra)} · 1인 주문 {won(model.spend)} · 재료비 뺀 비율 {model.margin}% · 수수료 {FEE}% 반영</p>
      <p className="mt-1 text-[13px] font-semibold text-mint">선주문은 문 여는 비용을 미리 받아 두는 안전장치예요. 현장 손님은 전부 추가 수익입니다.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="strategy-use" type="button" aria-pressed={people===result.target} onClick={()=>onApply(result.target)}>
          {model.goal>0?"목표 이익":"손익분기"} {result.target}명 {people===result.target?"적용 중":"적용"}
        </button>
        <button className="subaction" type="button" onClick={()=>onApply(result.target+1)}>한 명 더 여유 두기</button>
      </div>
    </> : <p role="alert">비용과 목표는 0 이상, 객단가는 1원 이상, 비율은 1~100으로 입력해 주세요.</p>}
  </section>;
}

export function ShiftPlan({row, model, st, eventId, inflow}:{row:ShopAgg;model:Assumptions;st:State;eventId:string;/** 예보된 동네 이동 증가분(건) */ inflow?:number}){
  const current = economics(afterFee(model),row.preselect);
  // 확정 매출은 관객이 실제로 결제한 금액으로 센다(기록이 없는 인원만 예상 주문액)
  const mine=st.sels.filter(s=>s.shopId===row.shop.id && s.eventId===eventId);
  const paidPeople=mine.reduce((a,s)=>a+(s.amount?(s.people??1):0),0);
  const paid=mine.reduce((a,s)=>a+(s.amount??0),0)+Math.max(0,row.preselect-paidPeople)*model.spend;
  if(!current) return null;
  const peak = [...row.slots].sort((x,y)=>y.n-x.n)[0];
  const takeout = st.sels.filter(s=>s.shopId===row.shop.id && s.eventId===eventId && s.mode==="포장").reduce((a,s)=>a+(s.people??1),0);
  const previous = st.regs.filter(r=>r.shopId===row.shop.id && r.eventId!==eventId);
  return <div className="strategy mt-4">
    <p className="text-[13px] font-bold text-mint">우리 가게 운영 판단 · 입력값으로 추정</p>
    <h3 className="mt-1 text-xl font-extrabold">{current.net>=0 ? <>연장 비용 회수 · 남는 돈 <span className="text-mint">+{won(current.net)}</span></> : "연장 비용 회수까지 "+(current.minimum-row.preselect)+"명 더"}</h3>
    <p className="mt-2 text-[14px]">선주문 {row.preselect}명 · 연장 비용 {won(model.extra)}{current.net>=0?"과 수수료를 빼고 남는 돈":" 중 "+won(Math.max(0,current.net+model.extra))+" 회수"}</p>
    {!!inflow && inflow>0 && <p className="mt-2 rounded-xl bg-night-2 px-3 py-2 text-[14px] font-bold">예보 유입 <span className="num text-navy">+{inflow}건</span> · 현장 손님은 전부 추가 수익</p>}
    {row.preselect>0 && <div className="mt-3 grid grid-cols-2 gap-2"><div className="rounded-xl bg-night-2 p-3"><p className="label">선주문 확정 매출</p><b className="num mt-1 block text-xl font-extrabold text-navy">{won(paid)}</b></div><div className="rounded-xl bg-night-2 p-3"><p className="label">수수료 {FEE}% · 방문 확인 뒤</p><b className="num mt-1 block text-xl font-extrabold">{won(Math.round(paid*FEE/100))}</b></div></div>}
    <p className="mt-2 text-[13px] text-ink-2">{peak ? fmtMin(peak.t)+" 전후에 선택 "+peak.n+"명 집중 · 조리 순서를 정해 두세요." : "모집 중에는 재료 준비를 나눠서 해 보세요."}</p>
    {!!row.takeoutQty && <p className="mt-1 text-[13px]">이 기기 포장 의향 {takeout}명 / 준비 {row.takeoutQty}개</p>}
    {current.net>=0 && current.oneLess<0 && <p className="mt-2 text-sm text-pink-2">1명 덜 오면 {won(current.oneLess)} · 포장 재료부터 나눠 준비하세요.</p>}
    {(()=>{const out=st.sels.filter(s=>s.shopId===row.shop.id && s.eventId===eventId && s.leftAt && !s.visitedAt).reduce((a,s)=>a+(s.people??1),0);
      return out>0
        ? <p className="mt-3 rounded-xl bg-mint/15 px-3 py-2.5 text-[15px] font-extrabold text-mint" role="status">관객 {out}명이 방금 공연장을 나왔어요 · 지금 조리 시작</p>
        : <p className="mt-2 text-[13px]"><b className="text-mint">조리는 출발 알림 뒤에</b> · 관객이 공연장을 나서면 바로 알려 드려요.</p>;})()}
    <PreorderRules className="mt-2" />
    {previous.length>0 && <details className="mt-2"><summary className="cursor-pointer font-bold">같은 가게의 다른 회차 {previous.length}개</summary>
      {previous.map(reg=>{
        const sels=st.sels.filter(s=>s.eventId===reg.eventId && s.shopId===row.shop.id);
        const count=(visited:boolean)=>sels.filter(s=>!visited||s.visitedAt).reduce((a,s)=>a+(s.people??1),0);
        const date=reg.eventId.split("-")[1];
        return <p className="py-1 text-[13px]" key={reg.eventId}>{date?.slice(4,6)}/{date?.slice(6)} · 선택 {count(false)}명 · 연결 방문 {count(true)}명{reg.closing && <> · 영업일지 추정 {won(closingNet(reg.closing))}</>}</p>;
      })}
    </details>}
  </div>;
}

export function ClosingLog({reg}:{reg:Reg}){
  const saved=reg.closing;
  const [orders,setOrders]=useState(saved?String(saved.orders):"");
  const [gross,setGross]=useState(saved?String(saved.gross):"");
  const [extra,setExtra]=useState(String(saved?.extra??reg.model?.extra??BASE.extra));
  const margin=reg.model?.margin??BASE.margin;
  const entry={orders:Number(orders),gross:Number(gross),extra:Number(extra),margin};
  const valid=[orders,gross,extra].every(x=>x!==""&&Number.isSafeInteger(Number(x))&&Number(x)>=0&&Number(x)<=1e9) && (entry.orders>0 || entry.gross===0);
  const fields=[["연장 시간 주문",orders,setOrders,"건"],["연장 시간 주문액",gross,setGross,"원"],["실제 추가 비용",extra,setExtra,"원"]] as const;
  const net=closingNet(entry);
  return <div data-no-tr>
    {saved && <div className="strategy mt-4" role="status">
      <p className="font-bold text-mint">마감 일지 · 점주 입력</p>
      <p className="font-bold text-lg">주문 {saved.orders}건 · 추정 손익 {won(closingNet(saved))}</p>
      <p className="text-sm text-ink-2">주문액 {won(saved.gross)} × {saved.margin}% − {won(saved.extra)}</p>
      <p className="mt-2 text-sm">{closingNet(saved)<0?"다음에는 최소 선택 인원을 높이거나 포장 위주로 운영해 보세요.":"같은 조건을 다음 회차에도 적용해 손익을 비교해 보세요."}</p>
    </div>}
    <details className="fold mt-3">
      <summary>{saved?"마감 일지 수정":"영업 후 주문액과 비용 기록"}</summary>
      <p className="mb-3 text-sm text-ink-2">평소 마감 뒤 받은 주문만 적으세요. QR 방문은 주문으로 자동 집계하지 않아요. 이 브라우저에서만 볼 수 있어요.</p>
      <form className="strategy" onSubmit={e=>{e.preventDefault();if(!valid)return;actions.recordClosing(reg.eventId,reg.shopId,entry);e.currentTarget.closest("details")?.removeAttribute("open");}}>
        {fields.map(([label,value,change,unit])=><label key={label} className="money-field mb-2">{label}<input value={value} required type="number" inputMode="numeric" min={0} max={1e9} onChange={e=>change(e.target.value)}/>{unit}</label>)}
        {valid?<p className="font-bold">마진 {margin}% 가정 · 손익 {won(net)}</p>:<p className="text-sm">주문 건수와 금액을 0 이상 정수로 입력하세요.</p>}
        <button className="btn btn-primary mt-3 w-full" disabled={!valid} type="submit">이 회차에 저장</button>
        {saved && <button className="subaction" type="button" onClick={()=>{if(window.confirm("이 회차의 마감 일지만 지울까요?"))actions.recordClosing(reg.eventId,reg.shopId,undefined);}}>일지 지우기</button>}
      </form>
    </details>
  </div>;
}
