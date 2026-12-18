import Link from "next/link";

const STEPS = [
  { n: 1, href: "/", label: "예보 보기" }, { n: 2, href: "/merchant", label: "사장님 준비 등록" }, { n: 3, href: "/audience", label: "관객 가게 선택" },
  { n: 4, href: "/merchant#qr", label: "QR 방문 확인" }, { n: 5, href: "/report", label: "다음 날 리포트" },
];
/** 심사·시연용: 지금 몇 번째인지와 다음 화면 */
export default function DemoSteps({ at, next: href }: { at: number; /** 다음 단계로 갈 주소를 바꿀 때(고른 가게의 방문 확인 화면 등) */ next?: string }) {
  const found = STEPS.find((s) => s.n === at + 1);
  const next = found && href ? { ...found, href } : found;
  return (
    <div className="no-print mt-10 rounded-[22px] bg-night-3 p-4">
      <div className="flex items-center gap-2">
        <p className="text-[13px] font-bold text-ink-2">둘러보기 {at}/5</p>
        <div className="flex flex-1 gap-1">{STEPS.map((s) => s.n===4&&!href&&at<4?<span key={s.n} className="flex-1 py-3"><i className="block h-2 rounded-full bg-line"/></span>:<Link key={s.n} href={s.n===4&&href?href:s.href} aria-label={`${s.n}. ${s.label}`} className="flex-1 py-3"><i className={`block h-2 rounded-full ${s.n <= at ? "bg-navy" : "bg-line"}`} /></Link>)}</div>
      </div>
      {next ? <Link href={next.href} className="btn btn-primary mt-3 w-full">다음: {next.label} →</Link> : <Link href="/policy" className="btn btn-primary mt-3 w-full">누가 어떻게 쓰는지 보기 →</Link>}
    </div>
  );
}
