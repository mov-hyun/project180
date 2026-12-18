// Node 24. 브라우저나 외부 API 없이 실제 행사와 점포 파일로 검증한다.
import test, {beforeEach} from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFileSync} from "node:fs";
registerHooks({resolve(name,ctx,next){
  if(ctx.parentURL?.endsWith(".ts") && /^\.\/\w+$/.test(name)) return next(name+".ts",ctx);
  return next(name,ctx);
}});
const {actions,getState}=await import("../src/lib/store.ts");
const {aggregate,arrival}=await import("../src/lib/agg.ts");
const {fmtMin,dday,expEnd,toMin,planFor}=await import("../src/lib/calc.ts");
const {demoId,venueOf,district}=await import("../src/lib/venue.ts");
const {economics,BASE,compareGroups,closingNet}=await import("../src/lib/strategy.ts");
const {stationMatches}=await import("../src/lib/stationSearch.ts");
const data=name=>JSON.parse(readFileSync(new URL("../public/data/"+name+".json",import.meta.url),"utf8"));
const events=data("events").events.filter(x=>x.kind==="upcoming");
const files=[data("shops"),data("shops-gocheok")];
const all=files.flatMap(f=>f.items);
const ev=events.find(x=>x.id==="kspo-20261224-1930");
const key={eventId:ev.id,shopId:demoId(ev.venue)};
const shop=all.find(s=>s.id===key.shopId);
const now=new Date("2026-12-19T01:30:00+09:00");
const register=manual=>actions.register({...key,minPeople:4,manual,extendedUntil:"24:00",takeoutQty:30,specialMenu:"",price:"",foreignMenu:false,lastOrderLead:15,model:BASE});
const pick=()=>actions.select({...key,home:"남위례",people:4,mode:"식사",arriveAt:arrival(ev,shop)});
const current=()=>aggregate(ev,[shop],getState(),now,true).rows[0];
beforeEach(()=>actions.reset());

test("손익분기와 손실, 영업비 변경, 반올림과 입력 경계",()=>{
  const OLD={...BASE,turnout:50,goal:0};
  assert.deepEqual(economics(OLD,4),{minimum:4,target:4,expected:2,net:0,oneLess:-6000});
  const high={...OLD,extra:20000};
  assert.equal(economics(high,4).net,-8000);
  assert.equal(economics(high,7).minimum,7);
  assert.equal(economics(high,7).net,1000);
  assert.equal(economics({...OLD,goal:6000},6).target,6);
  for(const turnout of [0,101,NaN])assert.equal(economics({...OLD,turnout},4),null);
});
test("비교군의 분모·방문 수 검증과 방문율 차이",()=>{
  assert.equal(compareGroups(2500,100,2500,50).extra,50);
  assert.equal(compareGroups(10,2,10,0).ratio,null);
  assert.equal(compareGroups(10,2,0,0),null);
  assert.equal(compareGroups(10,11,10,0),null);
});
test("한국 자정, 역명 검색, 지원하지 않는 검색어",()=>{
  assert.equal(dday("2026-12-19",new Date("2026-12-18T14:59Z")),1);
  assert.equal(dday("2026-12-19",new Date("2026-12-18T15:00Z")),0);
  for(const [s,q] of [["강남","Gangnam station"],["서울역","Seoul Station"],["홍대입구","Hongik Univ."],["잠실","Jamsil"],["남위례","남위례역"]]) assert.ok(stationMatches(s,q),s);
  assert.equal(stationMatches("강남","Station"),false);
});
test("두 공연장의 첫 화면과 관객 화면에 적용할 동일한 시간 계산",()=>{
  for(const [i,name,home,expected] of [[0,"THE BOYZ","남위례",52],[1,"Stray Kids","강남",87]]){
    const e=events.find(x=>x.artist===name);
    const stores=files[i],s=stores.items.find(x=>x.id===demoId(e.venue));
    const t=data(i?"transit-gocheok":"transit");
    const p=planFor({...e,durationMin:expEnd(e)-toMin(e.start)},s,t.homes.find(x=>x.station===home),stores.pilotArea.stations,"24:00");
    assert.equal(p.stayMin,expected);
    assert.equal(p.arriveShop,arrival(e,s));
    assert.ok(p.leaveShop+p.walkToStation+10<=p.lastDeparture);
    if(i===0){ assert.equal(fmtMin(p.arriveShop),"23:08");assert.equal(fmtMin(p.leaveShop),"00:00"); }
  }
});
test("점주 등록 → 의향 4명 → 자동 확정 → 취소해도 약속 유지 → 다시 선택 → QR 한 건",()=>{
  register(false);
  assert.equal(current().confirmed,false);
  const first=pick();assert.equal(current().confirmed,true);
  actions.cancel(first.id);assert.equal(current().confirmed,true);
  assert.equal(current().preselect,0);
  pick();pick();assert.equal(current().preselect,4);
  assert.equal(actions.visit(ev.id,shop.id).kind,"linked");
  assert.equal(actions.visit(ev.id,shop.id).kind,"duplicate");
  assert.equal(current().linked,4);assert.equal(current().scans,1);
  assert.equal(current().walkin,0);
});
test("점주 직접 확인 전에는 QR 불가, 영업 종료 후에도 방문 차단",()=>{
  register(true);pick();
  assert.equal(current().waiting,true);
  assert.equal(actions.visit(ev.id,shop.id).kind,"pending");
  actions.confirm(ev.id,shop.id);assert.equal(current().confirmed,true);
  actions.close(ev.id,shop.id);assert.equal(current().closed,true);assert.equal(current().confirmed,false);
  assert.equal(actions.visit(ev.id,shop.id).kind,"pending");
  assert.equal(current().scans,0);
});
test("현장 QR은 선택 전환율에서 제외하고 다른 공연의 기록과 섞지 않음",()=>{
  register(false);pick();
  const e=events.find(x=>x.artist==="Stray Kids"),s=all.find(x=>x.id===demoId(e.venue));
  assert.equal(actions.visit(e.id,s.id).kind,"walkin");
  const t=aggregate(e,[s],getState(),now,true).total;
  assert.equal(t.walkin,1);assert.equal(t.linked,0);assert.equal(t.conv,null);assert.equal(current().scans,0);
});
test("모든 예정 회차에서 권역·시드·집계 불변식 확인",()=>{
  assert.ok(events.length>0);
  for(const e of events){
    const stores=all.filter(s=>venueOf(s)===e.venue);
    assert.ok(stores.length>0);
    const {rows,total}=aggregate(e,stores,getState(),now,true);
    for(const r of rows){
      assert.notEqual(district(r.shop.dong),"기타");
      if(!r.confirmed)assert.equal(r.linked,0);
      if(r.linked)assert.ok(arrival(e,r.shop)<toMin(r.extendedUntil??r.shop.closesAt));
      assert.ok(r.linked<=r.preselect);
      assert.equal(r.slots.reduce((n,x)=>n+x.n,0),r.preselect);
    }
    assert.ok(total.conv===null||total.conv<=1);
    assert.equal(aggregate(e,stores,getState(),now,false).total.scans,dday(e.date,now)<0?total.scans:0);
  }
});

test("점주의 마감 일지는 QR과 독립적이며 등록 수정 시에도 보존",()=>{
  register(false);
  assert.equal(current().linked,0);
  const entry={orders:3,gross:30000,margin:60,extra:12000};
  actions.recordClosing(ev.id,shop.id,entry);register(false);
  assert.equal(closingNet(getState().regs[0].closing),6000);
  assert.equal(current().scans,0);
  actions.recordClosing(ev.id,shop.id,undefined);
  assert.equal(getState().regs[0].closing,undefined);
});
