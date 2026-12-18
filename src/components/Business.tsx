"use client";
import {useState} from "react";
import { PreorderRules } from "./Rules";
import Link from "next/link";
import { BASE, FEE, compareGroups, economics, won } from "@/lib/strategy";
import { useStore } from "@/lib/store";

function Metric({name,value}:{name:string;value:string}){
  return <div className="bg-night-2 rounded-xl p-3"><p className="label">{name}</p><b className="num block text-xl font-bold mt-1">{value}</b></div>;
}

export function Business(){
  const st=useStore();
  const reg=st.regs.find(x=>x.eventId===st.eventId && x.shopId===st.shopId);
  const model = reg?.model ?? BASE;
  const [fee,setFee]=useState(FEE);
  const [stores,setStores]=useState(40);
  const [people,setPeople]=useState(8);
  const [nights,setNights]=useState(8);
  const valid=[people,nights].every(n=>Number.isSafeInteger(n)&& n>=0 && n<=100000);
  const sales=people*model.spend, cut=Math.round(sales*fee/100);
  return <>
    <div className="opening">
      <div>
        <p className="text-lamp text-sm font-bold">소상공인 선주문 수수료 모델</p>
        <h2 className="text-[23px] font-bold leading-snug mt-2">손님이 온 만큼만 냅니다</h2>
        <p className="text-sm mt-2">예보와 영업 등록은 무료예요. 관객이 서울사랑상품권·온누리상품권·카드로 미리 주문하면 사장님은 확정된 매출을 보고 연장을 정하고, 방문이 확인된 주문에만 수수료를 냅니다.</p>
      </div>
      <Link className="btn btn-primary" href="/merchant">내 가게 손익 계산하기 →</Link>
    </div>
    <section className="strategy">
      <p className="text-mint font-bold text-[13px]">수수료 · 직접 계산해 보세요</p>
      <h2 className="text-xl font-bold mt-1">공연 한 번에 사장님은 얼마를 벌고, 얼마를 낼까?</h2>
      <p className="mt-2 text-ink-2">{reg?.model?"이 기기에서 등록한 값":"예시 값"} · 1인 주문 {won(model.spend)}</p>
      <div className="choice-tabs my-3 !bg-night-2">{[3,5,7].map(n=><button type="button" key={n} aria-pressed={fee===n} onClick={()=>setFee(n)}>수수료 {n}%</button>)}</div>
      <label className="money-field">공연 한 번 선주문 손님<input type="number" min={0} inputMode="numeric" value={Number.isNaN(people)?"":people} onChange={e=>setPeople(e.target.valueAsNumber)}/>명</label>
      <label className="money-field mt-2">한 달 공연일<input type="number" min={0} inputMode="numeric" value={Number.isNaN(nights)?"":nights} onChange={e=>setNights(e.target.valueAsNumber)}/>일</label>
      {valid?<div className="grid grid-cols-2 gap-2 mt-3" aria-live="polite">
        <Metric name="사장님 확정 매출 · 1회" value={won(sales)}/>
        <Metric name={"수수료 "+fee+"% · 1회"} value={won(cut)}/>
        <Metric name="사장님 한 달 매출" value={won(sales*nights)}/>
        <Metric name="사장님 한 달 수수료" value={won(cut*nights)}/>
      </div>:<p role="alert">0 이상 10만 이하의 정수를 입력하세요.</p>}
      <p className="mt-2 text-[13px] text-ink-2">선주문이 없으면 내는 돈도 없습니다. 조리는 관객이 공연장을 나섰다고 알린 뒤에 시작하므로, 공연이 길어져도 음식이 버려지지 않습니다.</p>
      <div className="border-t border-line mt-4 pt-4">
        <h3 className="font-bold">참여 점포 수별 월 수수료 매출</h3>
        <div className="flex flex-wrap gap-2 mt-2">{[10,40,100,500].map(n=><button className="chip !bg-night-2 aria-pressed:!bg-navy" type="button" key={n} aria-pressed={stores===n} onClick={()=>setStores(n)}>{n}곳</button>)}</div>
        {valid && <p className="mt-2 num">{stores}곳 × {won(cut)} × {nights}일 = <b className="text-navy text-xl">{won(stores*cut*nights)}</b></p>}
        <p className="text-[13px] text-ink-2">방이1·2동에서 영업 중인 음식점만 1,095곳입니다(송파구 인허가 기준).</p>
      </div>
    </section>
    <PreorderRules open className="mt-4" />
    <Supply model={model} threshold={reg?.minPeople}/>
    <section className="my-6">
      <h2 className="font-bold text-xl mb-3">송파에서 시작해 서울 공연장으로 넓힙니다</h2>
      <ol className="space-y-3 text-[15px]">
        <li><b className="text-navy">1 · 모집</b>　방이1·2동 상인회와 함께 40곳부터 시작합니다. 예보와 영업 등록은 무료라 참여 부담이 없습니다.</li>
        <li><b className="text-navy">2 · 관객 유입</b>　예매 확인 링크와 퇴장 동선 QR 하나로 관객이 귀갓길 가게를 고릅니다.</li>
        <li><b className="text-navy">3 · 선주문</b>　서울사랑상품권·온누리상품권 결제를 붙여 골목 상권 소비로 잇고, 방문이 확인된 주문에서 수수료를 받습니다.</li>
        <li><b className="text-navy">4 · 확장</b>　고척스카이돔·서울아레나·잠실로 넓히고, 자치구·공연장에는 행사별 운영 보고서를 제공합니다.</li>
      </ol>
    </section>
  </>;
}

function Supply({model,threshold}:{model:typeof BASE;threshold?:number}){
  const [rate,setRate]=useState(10);
  const [stores,setStores]=useState(6);
  const [reach,setReach]=useState(5000);
  const people=Math.max(1,threshold??0,economics(model,0)?.target??0);
  const rounds=8;
  const required=stores*people*rounds;
  const valid=Number.isSafeInteger(reach)&&reach>0&&reach<=10000000;
  return <details className="fold mt-4"><summary>매회 몇 곳이 연장 조건을 채울 수 있을까?</summary>
    <div className="strategy">
      <p className="text-sm mb-3">공연 8회 기준 · 점포마다 {people}명 필요 · 한 명이 한 곳을 선택합니다.</p>
      <label className="money-field">안내 도달 합계<input type="number" min={1} max={10000000} inputMode="numeric" value={Number.isNaN(reach)?"":reach} onChange={e=>setReach(e.target.valueAsNumber)}/>명</label>
      <p className="mt-3 font-bold">안내 후 가게 선택률</p>
      <div className="choice-tabs">{[5,10,15,20].map(n=><button type="button" key={n} aria-pressed={n===rate} onClick={()=>setRate(n)}>{n}%</button>)}</div>
      <p className="mt-2 font-bold">매회 연장을 모집하는 점포</p>
      <div className="choice-tabs">{[4,6,12,24].map(n=><button type="button" key={n} aria-pressed={n===stores} onClick={()=>setStores(n)}>{n}곳</button>)}</div>
      {valid?<div aria-live="polite">
        <div className="grid grid-cols-2 gap-2 mt-3"><Metric name="회차·점포당 평균 선택" value={(reach*rate/100/rounds/stores).toFixed(1)+"명"}/><Metric name="필요 선택률" value={(required/reach*100).toFixed(2)+"%"}/></div>
        <p className="mt-3 text-sm">회차당 약 {Math.floor(reach*rate/100/rounds)}명 선택 가정 · 고르게 나뉘면 최대 {Math.min(stores,Math.floor(reach*rate/100/rounds/people))}곳이 기준을 채웁니다.</p>
        <p className="mt-2 text-sm font-bold">{reach*rate/100<required?"먼저 연장 희망 점포 수를 줄이고 회차별로 번갈아 모집하세요.":"가게별 수요가 달라요. 실제 선택이 모인 곳부터 준비하세요."}</p>
      </div>:<p>안내 인원을 1명에서 1천만 명 사이의 정수로 입력해 주세요.</p>}
    </div>
  </details>;
}

const labels=["안내군 전체","안내군 방문","비교군 전체","비교군 방문"];
export function PilotComparison(){
  const [inputs,setInputs]=useState(["","","",""]);
  const [cost,setCost]=useState("");
  const [example,setExample]=useState(false);
  const [a,av,b,bv]=inputs.map(Number);
  const ready=inputs.every(x=>x.trim()!=="");
  const stats=ready?compareGroups(a,av,b,bv):null;
  const percent=(n:number)=>(n*100).toFixed(1)+"%";
  return <details className="fold">
    <summary>실증 설계 · 안내 링크가 방문을 늘렸을까?</summary>
    <p className="text-sm mb-2">한 회차 예매자를 무작위로 나눠 한쪽에만 귀갓길 링크를 보냅니다. 두 집단 모두 같은 방식으로 확인한 고유 방문자 수를 입력하세요. 현재 QR 시연과 독립된 계산입니다.</p>
    <div className="strategy">
      <p className="font-bold mb-2">{example?"가상 예시로 계산 중":inputs.every(x=>!x)?"실증 전 · 미측정":"직접 입력 시나리오"}</p>
      {labels.map((label,i)=><label className="money-field mb-1" key={label}>{label}
        <input type="number" inputMode="numeric" min={i%2?0:1} value={inputs[i]} onChange={e=>{setInputs(inputs.map((v,j)=>j===i?e.target.value:v));}}/>명
      </label>)}
      <label className="money-field">안내 운영비 합계<input type="number" inputMode="numeric" min={0} placeholder="선택" value={cost} onChange={e=>setCost(e.target.value)}/>원</label>
      <div className="flex gap-4">
        <button className="subaction" type="button" onClick={()=>{setInputs(["2500","100","2500","50"]);setCost("500000");setExample(true);}}>가상 예시 넣기</button>
        <button className="subaction" type="button" onClick={()=>{setInputs(["","","",""]);setCost("");setExample(false);}}>비우기</button>
      </div>
      {stats?<div aria-live="polite">
        <div className="grid gap-2 grid-cols-2"><Metric name="안내군 방문율" value={percent(stats.reach)}/><Metric name="비교군 방문율" value={percent(stats.control)}/></div>
        <p className="mt-3 text-base font-bold">차이 {stats.diff>0?"+":""}{(stats.diff*100).toFixed(1)}%p · {stats.ratio===null?"배수 계산 불가":stats.ratio.toFixed(2)+"배"}</p>
        <p className="text-sm">비교군 방문율을 기준으로 안내군에서 약 {Math.abs(stats.extra)}명 {stats.extra<0?"감소":stats.extra>0?"증가":"차이"}</p>
        {cost!=="" && <p className="text-sm mt-1">{Number(cost)<0?"운영비는 0 이상이어야 해요.":stats.extra>0?"추가 방문 1명당 약 "+won(Math.round(Number(cost)/stats.extra)):"추가 방문이 없어 단가를 계산하지 않습니다."}</p>}
      </div>:ready?<p role="alert">전체는 1명 이상, 방문은 0명부터 해당 전체 인원까지 정수로 입력하세요.</p>:<p>네 항목을 입력하면 방문율 차이를 계산합니다.</p>}
    </div>
    <p className="mt-3 text-sm text-ink-2">회차별 안내 비용과 두 집단의 확인 누락률을 함께 기록합니다. 차이의 일관성을 확인한 뒤 다음 회차 지원 점포와 예산을 정합니다.</p>
  </details>;
}
