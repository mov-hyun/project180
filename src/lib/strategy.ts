/** 이 기기의 점포별 가정. 마진은 주문 한 건당 직접비를 뺀 비율이다. */
export type Assumptions = {
  spend: number; margin: number; turnout: number; extra: number; goal: number;
};
// 선결제 선주문이라 고른 손님은 온다고 본다(방문율 100%). 기준 인원은 본전이 아니라 남길 돈으로 잡는다.
export const BASE: Assumptions = { spend: 10000, margin: 60, turnout: 100, extra: 12000, goal: 10000 };
export function economics(model: Assumptions, people: number) {
  const { spend, margin, turnout, extra, goal } = model;
  const valid = [spend, margin, turnout, extra, goal, people].every(Number.isFinite) &&
    spend > 0 && margin > 0 && margin <= 100 && turnout > 0 && turnout <= 100 && extra >= 0 && goal >= 0 && people >= 0;
  if (!valid) return null;
  const covers = (amount: number) => Math.ceil(amount * 10000 / (spend * margin * turnout));
  const contribution = spend * margin / 100;
  return {
    minimum: covers(extra), target: covers(extra + goal),
    expected: Math.round(people * turnout / 10) / 10,
    net: Math.round(people * contribution * turnout / 100 - extra),
    oneLess: Math.round(Math.max(0, people * turnout / 100 - 1) * contribution - extra),
  };
}
/** 선주문 수수료를 낸 뒤 기준으로 손익을 본다. */
export const afterFee = (m: Assumptions): Assumptions => ({ ...m, margin: Math.max(1, m.margin - FEE) });
export function compareGroups(a: number, av: number, b: number, bv: number) {
  if (![a, av, b, bv].every(x => Number.isSafeInteger(x) && x >= 0) || !a || !b || av > a || bv > b) return null;
  const diff = av / a - bv / b;
  return { reach: av / a, control: bv / b, diff, extra: Math.round(diff * a), ratio: bv > 0 ? av * b / (a * bv) : null };
}
/** 선주문 수수료율(%)과 시연용 결제 수단 */
export const FEE = 5;
export const PAYS = ["서울사랑상품권", "온누리상품권", "카드"] as const;
export const won = (n: number) => n.toLocaleString("ko-KR") + "원";

export function closingNet({gross,extra,margin}:{gross:number;extra:number;margin:number}){
  return Math.round(gross*margin/100-extra);
}
