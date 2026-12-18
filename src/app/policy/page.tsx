import Link from "next/link";
import { getForecasts, getPrep, getShops } from "@/lib/server-data";
import { Facts, Section, Stat, Tag } from "@/components/ui";
import {Business} from "@/components/Business";
import ImpactCalc from "@/components/ImpactCalc";

export const metadata = { title: "이렇게 씁니다 — 프로젝트180" };
const POLICIES = [
  { t: "공연일 골목 예보를 열린데이터로 재공개", d: "서울시가 이미 가진 생활이동으로 만든 공연일 유입 후보 권역을 공연 사흘 전 공개하면, 상인회·배달·교통 서비스가 함께 씁니다.", who: "서울시 데이터전략과" },
  { t: "공연일 한정 연장영업 지원을 ‘예보 권역’에만", d: "야간 영업 지원을 반경이 아니라 예보 상위 권역·첫 한 시간에 맞추면 같은 예산으로 대상을 좁힐 수 있습니다.", who: "자치구 지역경제과" },
  { t: "공연장 대관 조건에 ‘귀갓길 안내 링크’ 포함", d: "예매 확인 문자·현장 전광판에 링크 한 줄. 관객은 막차 안에서 들를 가게를 미리 고르고 분산 퇴장에도 도움이 됩니다.", who: "공연장 운영 기관" },
  { t: "다음 날 리포트를 야간경제 사업 성과 지표로", d: "준비한 가게 수·미리 고른 인원·QR 방문 확인을 공연일마다 같은 양식으로 쌓아 비교합니다.", who: "서울시·SBA" },
];
export default function Page() {
  const validation=getForecasts().validation;
  const v=validation.byPopulation.find(b=>b.population==="domestic")!;
  const shops = getShops();
  const open = Object.values(shops.pilotArea.stats).reduce((a, s) => a + s.openCount, 0);
  const night = getPrep().dongStats;
  const fc = getForecasts().forecasts.find(f=>f.eventId==="kspo-20261224-1930");
  const hour=fc?.outflow.findIndex(o=>o.offset===0)??-1;
  const trips = (codes:string[])=>codes.reduce((sum,c)=>sum+Math.max(0,fc?.hourly?.[c]?.[hour]??0),0);
  const base = [
    {key:"pilot",label:"방이1·2동",trips:trips(["11710561","11710562"])},
    {key:"top5",label:"상위 5개 동",trips:trips(fc?.predicted.map(x=>x.dong)??[])},
  ];
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="h1">점주에게는 영업 판단을,<br/>관객에게는 식사할 시간을</h1>
      <Business/>
      {fc && hour>=0 && <details className="fold mt-4"><summary>권역별 소비 가정 더 보기</summary>
        <p className="mb-3 text-sm">12월 24일 THE BOYZ · KSPO DOME · 종료 후 첫 60분 예보 구간({fc.window.label})을 매회 적용한 가정입니다.</p>
        <ImpactCalc base={base} venue="KSPO DOME" />
      </details>}

      <Section title="왜 ‘반경 1km·종료 시각 푸시’가 아닌가">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="예보 적중(첫 60분)" value={v.meanHits60.toFixed(1)} unit="/5곳" note={`평소 패턴 ${v.meanHitsNaive.toFixed(1)}곳`} />
          <Stat label="60~180분 적중" value={v.meanHits60to180.toFixed(1)} unit="/5곳" note="그래서 첫 한 시간만 예보" />
          <Stat label="방이1·2동 영업 음식점" value={open.toLocaleString()} unit="곳" note="송파구 인허가" />
          <Stat label="오륜동 21~24시 매출" value={((night["11710566"]?.foodNightShare ?? 0) * 100).toFixed(1)} unit="%" note={`방이2동 ${Math.round((night["11710562"]?.foodNightShare ?? 0) * 100)}%`} />
        </div>
        <Facts className="mt-3" items={[
          ["관객이 향하는 곳", "귀갓길 생활권", "방이·수서·반포 · 반경에 고르게 퍼지지 않음"],
          ["몰리는 시간", "끝난 뒤 두 시간", "방향은 첫 한 시간이 가장 잘 맞음"],
          ["그래서", "사흘 전 · 권역과 시간", "종료 시각 알림은 재료·인력 준비에 늦음", true],
        ]} />
      </Section>

      <Section title="다른 곳의 자료도 같은 방향입니다" sub="원문에서 숫자를 직접 확인했습니다">
        <ul className="space-y-3">
          {([
            ["왜 사흘 전인가", "50.2%", "외식업체 절반은 식재료를 일주일에 3~4번 삽니다. 사흘 전에 알면 다음 발주에 반영할 수 있습니다.", "한국농촌경제연구원 「2025 외식업체 경영실태 조사」 표 4-11", "https://www.mafra.go.kr/bbs/home/798/595246/download.do"],
            ["왜 반경이 아닌가", "+31.6%", "진해군항제 때 카드 매출은 1km 안에서는 뚜렷한 변화가 없었고, 2~5km 떨어진 곳에서 31.6% 늘었습니다.", "이루안·유예진·조대곤, 「지역축제의 경제적 효과」, 대한경영학회지 39(8), 2026", "https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART003380436"],
            ["왜 귀갓길 시간인가", "77%", "런던 시민의 77%는 집에 가는 방법이 어디로 갈지를 정한다고 답했고, 88%는 대중교통이 다니는 걸 알고 더 늦게까지 머문 적이 있습니다.", "런던교통공사 Commissioner’s report, 2026년 12월", "https://tfl.gov.uk/api/document/commissionersreportdecember2026.pdf?id=b4205c19-5ca0-4b97-bd4c-0b6d3e204343&type=document"],
          ] as [string, string, string, string, string][]).map(([q, n, t, src, url]) => (
            <li key={q} className="card flex items-start gap-4 p-5">
              <span className="num w-[92px] shrink-0 text-[22px] font-extrabold leading-8 text-navy">{n}</span>
              <span><b className="text-[15px]">{q}</b><span className="mt-1 block text-[14px] leading-6 text-ink-2">{t}</span><a href={url} target="_blank" rel="noreferrer" className="mt-1.5 block text-[12px] leading-5 text-ink-3 underline">{src}</a></span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="이렇게 쓸 수 있습니다">
        <ol className="space-y-2">
          {POLICIES.map((p, i) => (
            <li key={p.t} className="card p-4"><p className="font-extrabold"><span className="num mr-2 text-navy">{i + 1}</span>{p.t}</p><p className="mt-1 text-[14px] leading-6 text-ink-2">{p.d}</p><p className="mt-2"><Tag>{p.who}</Tag></p></li>
          ))}
        </ol>
      </Section>

      <Section title="누가 비용을 내는가">
        <div className="grid gap-2 sm:grid-cols-3">
          {[["자치구·서울시", "공연일 리포트 구독", "야간경제 사업의 성과 측정 도구. 공연장 1곳·분기 단위 계약."], ["공연장·기획사", "귀갓길 안내 링크", "퇴장 분산과 관객 편의. 대관·예매 안내에 포함."], ["소상공인", "기본 무료 · 선주문 수수료 5%", "예보와 영업 등록은 무료. 방문이 확인된 선주문에만 수수료를 냅니다."]].map(([a, b, c]) => <div key={a} className="card p-4"><p className="label">{a}</p><p className="mt-1 font-extrabold">{b}</p><p className="mt-1 text-[14px] leading-6 text-ink-2">{c}</p></div>)}
        </div>
      </Section>
      <div className="mt-6 grid gap-2 sm:grid-cols-2"><Link href="/report" className="btn btn-primary">D+1 리포트 보기</Link><Link href="/data" className="btn btn-ghost">데이터 출처와 한계</Link></div>
    </div>
  );
}
