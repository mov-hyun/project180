import { getEvents, getForecasts, getAudience, getMeta, getShops, getTransit } from "@/lib/server-data";
import { Section, Tag } from "@/components/ui";

export const metadata = { title: "데이터 출처·검증·한계 — 프로젝트180" };
export default function Page() {
  const meta = getMeta();
  const fc = getForecasts();
  const events = getEvents();
  const byId = new Map(events.map((e) => [e.id, e]));
  const dom = fc.validation.byPopulation.find((b) => b.population === "domestic")!;
  const all = fc.validation.byPopulation.find((b) => b.population === "all");
  const aud = getAudience() as unknown as { model: string; checkSummary: { checked: number; matched: number } };
  const assumed = events.filter((e) => e.kind === "upcoming" && e.endAssumed).length;
  const upcoming = events.filter((e) => e.kind === "upcoming").length;
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[22px] font-black leading-9 tracking-tight">데이터 출처 · 검증 · 한계</h1>
      <p className="mt-2 text-[15px] text-ink-2">화면의 모든 숫자는 아래 자료를 미리 계산한 정적 파일에서 나옵니다. 계산 시각 {meta.generatedAt.slice(0, 16).replace("T", " ")}.</p>

      <Section title="사용한 데이터">
        <ul className="space-y-2">
          {meta.sources.map((s) => (
            <li key={s.name} className="card p-4">
              <p className="flex flex-wrap items-center gap-1.5 font-extrabold">{s.name}{s.oaId !== "-" && <Tag tone="amber">{s.oaId}</Tag>}<Tag tone={s.stage === "사전 수집" ? "demo" : "plain"}>{s.stage}</Tag></p>
              <p className="mt-1 text-[14px] text-ink-2">{s.use}</p>
              <p className="mt-1 text-[13px] text-ink-3">기간: {s.period} · 출처 표기: {s.credit} · <a className="underline" href={s.url} target="_blank" rel="noreferrer">{s.provider}</a></p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="예보 검증 — 회차별 결과" right={<Tag>{fc.validation.label}</Tag>}>
        <div className="card overflow-x-auto p-4">
          <table className="w-full text-[14px]">
            <thead><tr className="border-b border-line text-left text-[13px] text-ink-3"><th className="py-2">공연일</th><th>공연</th><th className="text-right">예보 적중</th><th className="text-right">평소 패턴</th></tr></thead>
            <tbody>
              {dom.days.map((d) => { const e = byId.get(d.eventId); return <tr key={d.eventId} className="border-b border-line/60"><td className="num py-2">{e?.date}</td><td>{e?.artist}</td><td className={`num text-right font-bold ${d.hits > d.naive ? "text-navy" : ""}`}>{d.hits}/5</td><td className="num text-right text-ink-2">{d.naive}/5</td></tr>; })}
              <tr className="font-black"><td className="py-2" colSpan={2}>평균 ({dom.winTieLoss[0]}승 {dom.winTieLoss[1]}무 {dom.winTieLoss[2]}패)</td><td className="num text-right text-navy">{dom.meanHits60.toFixed(2)}</td><td className="num text-right">{dom.meanHitsNaive.toFixed(2)}</td></tr>
            </tbody>
          </table>
          <p className="mt-3 text-[13px] leading-5 text-ink-2">예보 = 그 공연보다 7일 이상 앞선, 다른 공연군의 종료 후 첫 60분 증가분 평균의 상위 5개 동. 평소 패턴 = 같은 요일 비공연일의 같은 시각 상위 5개 동. 종료 후 60~180분 구간은 평균 {dom.meanHits60to180.toFixed(2)}곳이라 예보하지 않습니다.{all && ` 외국인을 포함한 전체 이동 기준으로는 ${all.meanHits60.toFixed(2)}곳(평소 ${all.meanHitsNaive.toFixed(2)}곳)으로 낮아, 예보에는 내국인 이동만 씁니다.`}</p>
        </div>
      </Section>

      <Section title="한계와 주의">
        <ul className="card space-y-2 p-4 text-[14px] leading-6 text-ink-2">
          {[...meta.honesty, ...fc.validation.caveats.filter((c) => !meta.honesty.includes(c))].map((h) => <li key={h} className="flex gap-2"><span className="text-navy">•</span>{h}</li>)}
          <li className="flex gap-2"><span className="text-navy">•</span>예정 공연 {upcoming}회차 중 {assumed}회차는 러닝타임이 공지되지 않아 150분으로 가정했습니다(화면에 ‘추정’ 표기).</li>
          <li className="flex gap-2"><span className="text-navy">•</span>관객 프로필은 {aud.model} 추론입니다. 외국인 비중 등급은 실측이 있는 {aud.checkSummary.checked}회차 중 {aud.checkSummary.matched}회차에서 일치했습니다. 성별·연령은 생활이동에 없어 검증하지 못했습니다.</li>
          <li className="flex gap-2"><span className="text-navy">•</span>{getShops().notice}</li>
          <li className="flex gap-2"><span className="text-navy">•</span>{getTransit().notice}</li>
        </ul>
      </Section>

      <Section title="기존 연구와 이번에 새로 만든 것">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="card p-4"><p className="label">대회 전부터 있던 것</p><ul className="mt-2 space-y-1.5 text-[14px] text-ink-2">{meta.newVsPrior.prior.map((x) => <li key={x}>· {x}</li>)}</ul></div>
          <div className="card border-navy p-4"><p className="label text-navy">본선에서 새로 만든 것</p><ul className="mt-2 space-y-1.5 text-[14px] text-ink-2">{meta.newVsPrior.new.map((x) => <li key={x}>· {x}</li>)}</ul></div>
        </div>
      </Section>
    </div>
  );
}
