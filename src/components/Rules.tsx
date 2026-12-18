import { FEE } from "@/lib/strategy";

/** 선주문 규칙: 공연 종료 신호 하나에 조리·도착·취소를 모두 맞춘다. 관객·사장님·사업 모델 화면이 같은 표를 쓴다. */
const ROWS: [string, string, string][] = [
  ["공연 시작 전", "무료 취소", ""],
  ["공연장 나설 때", "한 번 누르면 조리 시작", ""],
  ["조금 늦게 끝나면", "같은 주문을 포장으로", "머물 시간 15~30분"],
  ["많이 늦게 끝나면", "낸 돈 그대로 그 가게 금액권", "15분 미만 · 30일 안에 사용"],
  ["조리 뒤 안 오면", "환불 없음", ""],
  ["가게가 닫으면", "전액 환불", ""],
];

export function PreorderRules({ open = false, className = "" }: { open?: boolean; className?: string }) {
  return (
    <details className={`fold ${className}`} open={open}>
      <summary>선주문 규칙 한눈에</summary>
      <ul className="divide-y divide-line/70 text-[13px] leading-5">
        {ROWS.map(([when, what, note]) => (
          <li key={when} className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="shrink-0 text-ink-2">{when}</span>
            <span className="text-right"><b className="font-extrabold text-ink">{what}</b>{note && <span className="block text-[12px] text-ink-3">{note}</span>}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12px] leading-5 text-ink-3">수수료 {FEE}%는 방문이 확인된 주문에만 · <b className="text-mint">12월 18일 DAY6 실측</b> 공연장 일대 인구 22:15 약 2만 명 → 22:50 약 6,750명</p>
    </details>
  );
}

/** 결제 수단 표시: 기관 로고가 아니라 자체로 그린 색 구분 아이콘(상품권·카드 모양) */
const PAY_COLOR: Record<string, string> = { "서울사랑상품권": "#ff3d77", "온누리상품권": "#0c8f5a", "카드": "#5b6472" };
export function PayIcon({ name }: { name: string }) {
  const c = PAY_COLOR[name] ?? "#5b6472";
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden className="shrink-0">
      <rect x=".5" y=".5" width="19" height="13" rx="3" fill={c} />
      {name === "카드"
        ? <><rect x="0" y="3.5" width="20" height="2.5" fill="#fff" opacity=".85" /><rect x="3" y="9" width="6" height="1.6" rx=".8" fill="#fff" opacity=".85" /></>
        : <><circle cx="6" cy="7" r="2.6" fill="#fff" opacity=".9" /><path d="M11 5h6M11 9h4" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity=".9" /></>}
    </svg>
  );
}
