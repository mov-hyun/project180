import { getEvents, getForecasts, getAudience, getMeta, getMl, getShops, getTransit, getTuning } from "@/lib/server-data";
import { More, Section, Tag } from "@/components/ui";

export const metadata = { title: "데이터 출처·검증·한계 — 프로젝트180" };
export default function Page() {
  const meta = getMeta();
  const fc = getForecasts();
  const events = getEvents();
  const byId = new Map(events.map((e) => [e.id, e]));
  const dom = fc.validation.byPopulation.find((b) => b.population === "domestic")!;
  const all = fc.validation.byPopulation.find((b) => b.population === "all");
  const aud = getAudience() as unknown as { model: string; checkSummary: { checked: number; matched: number } };
  const ml = getMl();
  const tune = getTuning();
  const val = fc.validation;
  const assumed = events.filter((e) => e.kind === "upcoming" && e.endAssumed).length;
  const upcoming = events.filter((e) => e.kind === "upcoming").length;
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[22px] font-extrabold leading-9 tracking-tight">데이터 출처 · 검증 · 한계</h1>
      <p className="mt-2 text-[15px] text-ink-2">예보는 사전 수집 자료에서 계산합니다. 날씨·열차는 조회 시점과 출처를 따로 표시하고, 상점과 QR은 가상 예시와 이 기기의 기록을 사용합니다. 계산 시각 {meta.generatedAt.slice(0, 16).replace("T", " ")}.</p>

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

      <Section title="예보 검증 — 회차별 결과" sub={fc.validation.label}>
        <div className="card overflow-x-auto p-4">
          <table className="w-full text-[14px]">
            <thead><tr className="border-b border-line text-left text-[13px] text-ink-3"><th className="py-2">공연일</th><th>공연</th><th className="text-right">예보 적중</th><th className="text-right">평소 패턴</th></tr></thead>
            <tbody>
              {dom.days.map((d) => { const e = byId.get(d.eventId); return <tr key={d.eventId} className="border-b border-line/60"><td className="num py-2">{e?.date}</td><td>{e?.artist}</td><td className={`num text-right font-bold ${d.hits > d.naive ? "text-navy" : ""}`}>{d.hits}/5</td><td className="num text-right text-ink-2">{d.naive}/5</td></tr>; })}
              <tr className="font-extrabold"><td className="py-2" colSpan={2}>평균 ({dom.winTieLoss[0]}승 {dom.winTieLoss[1]}무 {dom.winTieLoss[2]}패)</td><td className="num text-right text-navy">{dom.meanHits60.toFixed(2)}</td><td className="num text-right">{dom.meanHitsNaive.toFixed(2)}</td></tr>
            </tbody>
          </table>
          <More label="채점 방법">예보 = 그 행사보다 7일 이상 앞선 같은 공연장·같은 종류 행사의 증가분을 가중 평균한 값의 상위 5개 동({val.methodLabel ?? "공연장 평균"}). 평소 패턴 = 같은 요일 비교일의 같은 시각 상위 5개 동. 공지된 종료 시각 앞뒤 한 시간 안에서 이동이 가장 몰린 한 시간으로 채점했습니다{val.strict ? `(공지 시각 그대로 채점하면 ${val.strict.meanHits60.toFixed(2)}곳, 평소 ${val.strict.meanHitsNaive.toFixed(2)}곳)` : ""}. 그 뒤 두 시간은 평균 {dom.meanHits60to180.toFixed(2)}곳이라 예보하지 않습니다.{all && ` 외국인을 포함한 전체 이동 기준으로는 ${all.meanHits60.toFixed(2)}곳(평소 ${all.meanHitsNaive.toFixed(2)}곳)으로 낮아, 예보에는 내국인 이동만 씁니다.`}{val.original && ` 예선 때의 처음 시험(${val.original.label})은 ${val.original.meanHits60.toFixed(2)}곳, 평소 ${val.original.meanHitsNaive.toFixed(2)}곳이었습니다.`}</More>
        </div>
      </Section>

      {val.segments && val.segments.length > 0 && (
        <Section title="공연장·종류별 검증">
          <div className="grid gap-2 sm:grid-cols-3">
            {val.segments.map((x) => (
              <div key={x.key} className="card p-4">
                <p className="text-[13px] font-semibold text-ink-3">{x.label} · {x.days}일</p>
                <p className="num mt-1 text-[26px] font-extrabold leading-none text-navy">{x.meanHits60.toFixed(2)}<span className="text-[13px] font-bold text-ink-3"> /5곳</span></p>
                <p className="num mt-1.5 text-[13px] text-ink-2">평소 패턴 {x.meanHitsNaive.toFixed(2)}곳 · {x.winTieLoss[0]}승 {x.winTieLoss[1]}무 {x.winTieLoss[2]}패</p>
              </div>
            ))}
          </div>
        </Section>
      )}

      {ml.methods && ml.methods.length > 0 && (
        <Section title="예보 방식 비교" sub={`지난 행사 ${ml.nEval}일을 같은 조건으로 시험했습니다`}>
          <div className="card overflow-x-auto p-4">
            <table className="w-full text-[14px]">
              <thead><tr className="border-b border-line text-left text-[13px] text-ink-3"><th className="py-2">방식</th><th className="text-right">적중(5곳 중)</th><th className="text-right">동네별 오차</th><th className="text-right">전체 규모 오차</th></tr></thead>
              <tbody>
                {ml.methods.map((m) => <tr key={m.key} className={`border-b border-line/60 ${m.key === val.method ? "font-extrabold" : ""}`}><td className="py-2">{m.label}{m.key === val.method && <span className="ml-1.5 rounded-full bg-tint px-2 py-0.5 text-[11px] font-bold text-navy">예보에 사용</span>}</td><td className="num text-right">{m.meanHits60.toFixed(2)}</td><td className="num text-right">{m.meanAbsDongError.toFixed(1)}건</td><td className="num text-right">{Math.round(m.meanAbsOutflowError).toLocaleString()}건</td></tr>)}
                <tr className="text-ink-3"><td className="py-2">평소 패턴대로 찍기</td><td className="num text-right">{ml.methods[0].meanHitsNaive.toFixed(2)}</td><td className="text-right">-</td><td className="text-right">-</td></tr>
              </tbody>
            </table>
            <More label="학습 모델은 왜 쓰지 않나요">공연장·요일·시작 시각·소요 시간·가수·관객층(성별 비율, 나이대)·날씨·관객 수 등 변수 {ml.features}개를 붙여 LightGBM으로 학습했습니다. 지난 행사일이 {ml.nPast}일뿐이라 기준 방식보다 적중이 높지 않았고 동네별 오차는 더 컸습니다. 그래서 예보에는 가중 평균 방식을 쓰고, 학습 모델은 자료가 더 쌓이면 다시 비교합니다. 학습 일수가 8일에 못 미친 {ml.methods.find((m) => m.fallbackDays)?.fallbackDays ?? 0}일은 가중 평균으로 대신했습니다.</More>
          </div>
          {tune && (
            <div className="card mt-2 overflow-x-auto p-4">
              <p className="text-[15px] font-extrabold">학습 자료를 <span className="num">{tune.before}</span>건에서 <span className="num text-navy">{tune.samples}</span>건으로 늘려 다시 시험</p>
              <p className="mt-0.5 text-[13px] text-ink-3">가수 {tune.artists}팀 · 동네별 정답 {tune.labels.toLocaleString()}행 · 설정 72가지를 지난 자료로만 고른 뒤 {tune.testRange} {tune.testDays}일로 채점</p>
              <table className="mt-2 w-full text-[14px]">
                <thead><tr className="border-b border-line text-left text-[13px] text-ink-3"><th className="py-2">방식</th><th className="text-right">적중(5곳 중)</th><th className="text-right">전체 규모 오차</th></tr></thead>
                <tbody>{tune.methods.map((m) => <tr key={m.key} className="border-b border-line/60"><td className="py-2">{m.label}</td><td className="num text-right">{m.hits.toFixed(2)}</td><td className="num text-right">{m.flowErr ? `${m.flowErr.toLocaleString()}건` : "-"}</td></tr>)}</tbody>
              </table>
              <p className="mt-2 text-[13px] leading-5 text-ink-2">고른 학습 모델이 {tune.testDays}일에서는 조금 앞섰지만, 분기마다 다시 골라 본 {tune.rolling.days}일에서는 <b className="num">{tune.rolling.tuned.toFixed(2)}</b>곳 대 과거 평균 <b className="num">{tune.rolling.mean.toFixed(2)}</b>곳으로 비슷했습니다. 그래서 예보는 지금 방식을 그대로 씁니다.</p>
            </div>
          )}
          {tune?.curtain && tune.curtain.time.length > 0 && (
            <div className="card mt-2 overflow-x-auto p-4">
              <p className="text-[15px] font-extrabold">앵콜까지 끝나는 시각을 따로 예측해 본 시험</p>
              <p className="mt-0.5 text-[13px] text-ink-3">실제 종료 기록 {tune.curtain.clocks}건(앵콜 확인 {tune.curtain.withEncore}건)을 모아, 2026년 KSPO DOME 공연 {tune.curtain.time[0].n}회로 채점</p>
              <table className="mt-2 w-full text-[14px]">
                <thead><tr className="border-b border-line text-left text-[13px] text-ink-3"><th className="py-2">끝나는 시각 예측</th><th className="text-right">평균 오차</th><th className="text-right">시간대 적중</th></tr></thead>
                <tbody>{tune.curtain.time.map((m) => <tr key={m.key} className="border-b border-line/60"><td className="py-2">{m.label}</td><td className="num text-right">{m.mae.toFixed(1)}분</td><td className="num text-right">{m.hourHit}/{m.n}</td></tr>)}</tbody>
              </table>
              <p className="mt-2 text-[13px] leading-5 text-ink-2">공지 시각만 믿으면 평균 37분 어긋납니다. 관객·사장님 화면의 &lsquo;앵콜까지&rsquo; 시각은 학습 모델 값을 그 가수의 지난 공연 길이 범위 안으로 맞춘 것입니다.</p>
              {tune.curtain.area.length === 2 && <p className="mt-1.5 text-[13px] leading-5 text-ink-2">어느 동네로 가는지는 지난 공연 평균이 더 잘 맞았습니다(5곳 중 <b className="num">{tune.curtain.area[0].hits.toFixed(2)}</b>곳, 학습 모델 <b className="num">{tune.curtain.area[1].hits.toFixed(2)}</b>곳 · {tune.curtain.area[0].n}회). 그래서 끝나는 시각은 학습 모델, 동네 예보는 지난 공연 평균을 씁니다.</p>}
              {tune.curtain.rail && <p className="mt-1.5 text-[13px] leading-5 text-ink-2">지하철 승차 기록으로도 확인했습니다. 공연이 끝난 한 시간, 올림픽공원역 승차는 평소 같은 요일보다 5호선 <b className="num">{tune.curtain.rail.n}회 중 {tune.curtain.rail.l5.up}회</b>(중앙값 +{tune.curtain.rail.l5.med.toLocaleString()}명), 9호선 <b className="num">{tune.curtain.rail.l9.up}회</b>(+{tune.curtain.rail.l9.med.toLocaleString()}명) 늘었습니다. 서울 열린데이터광장 시간대별 승하차(OA-12921·OA-22441), {tune.curtain.rail.years} 공연 {tune.curtain.rail.n}회.</p>}
            </div>
          )}
          {ml.attendance && ml.attendance.length > 0 && (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {ml.attendance.map((a) => (
                <div key={a.kind} className="card p-4">
                  <p className="text-[13px] font-semibold text-ink-3">{a.kind === "baseball" ? "프로야구" : "콘서트"} · 관객 수를 확인한 {a.n}일</p>
                  <p className="mt-1 text-[15px] font-extrabold leading-6">관객 1,000명이 늘면 떠나는 이동 <span className="num text-navy">+{Math.round(a.per1000).toLocaleString()}건</span></p>
                  <p className="num mt-1 text-[13px] text-ink-2">상관계수 {a.pearson.toFixed(2)} · 순위 상관 {a.spearman.toFixed(2)}</p>
                </div>
              ))}
            </div>
          )}
          {ml.weather && (
            <div className="card mt-2 p-4">
              <p className="text-[15px] font-extrabold">날씨로 나눠 본 결과</p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {ml.weather.groups.map((g) => <div key={g.label} className="rounded-2xl bg-night-3 p-3"><p className="text-[12px] font-semibold text-ink-3">{g.label} {g.days}일</p><p className="num mt-1 text-[18px] font-extrabold leading-none">{g.meanHits?.toFixed(2) ?? "-"}<span className="text-[11px] font-bold text-ink-3"> /5곳</span></p><p className="num mt-1 text-[12px] text-ink-2">평소 {g.meanHitsNaive?.toFixed(2) ?? "-"} · 이동 +{g.medianTotal?.toLocaleString()}건</p></div>)}
              </div>
              <More label="읽는 법">{ml.weather.rule}. 비가 와도 적중과 이동 규모가 크게 달라지지 않았습니다. 기온별 차이에는 계절과 행사 종류가 섞여 있습니다. 그래서 날씨는 예보 숫자에 넣지 않고, 공연 끝날 무렵 날씨를 따로 보여 드립니다. 지난 날씨: {ml.weather.source}.</More>
            </div>
          )}
        </Section>
      )}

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
