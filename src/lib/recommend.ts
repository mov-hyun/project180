import "server-only";
import { venueOf } from "./venue";
import { cacheLife } from "next/cache";
import { getAllShopItems, getEvents, getForecasts } from "./server-data";

/** 관객이 고르는 값은 정해진 선택지뿐이다(자유 글을 받지 않는다) */
export const AGES = ["10", "20", "30", "40", "50"] as const;
export const WANTS = ["meal", "light", "drink", "sweet", "any"] as const;
export type Age = (typeof AGES)[number];
export type Want = (typeof WANTS)[number];
export type RecReq = { eventId: string; home: string; party: number; age: Age; want: Want; /** 지금 갈 수 있는 가게와 머물 수 있는 시간(분) */ cands: { id: string; stay: number }[] };
export type Pick = { id: string; reason: string; crowd: "한산" | "보통" | "붐빔" | "미확인" };
export type RecRes = { source: "ai" | "rule"; route: string; picks: Pick[] };

const AGE_LABEL: Record<Age, string> = { "10": "10대", "20": "20대", "30": "30대", "40": "40대", "50": "50대 이상" };
const WANT_LABEL: Record<Want, string> = { meal: "든든한 식사", light: "가볍게", drink: "한잔", sweet: "달달한 것", any: "아무거나" };
const WANT_CATS: Record<Want, string[]> = { meal: ["한식", "고기구이", "일식", "중식", "양식"], light: ["분식", "일식", "카페·디저트"], drink: ["치킨·호프", "주점", "고기구이"], sweet: ["카페·디저트"], any: [] };
const AGE_CATS: Record<Age, string[]> = { "10": ["분식", "카페·디저트", "양식", "치킨·호프"], "20": ["양식", "일식", "치킨·호프", "카페·디저트", "분식"], "30": ["일식", "한식", "주점", "고기구이", "양식"], "40": ["한식", "고기구이", "일식", "주점", "중식"], "50": ["한식", "고기구이", "중식", "일식"] };
const NEED: Record<Want, number> = { meal: 45, light: 25, drink: 60, sweet: 25, any: 30 };

type Cand = { id: string; name: string; category: string; menu: string; where: string; via: boolean; inc: number; crowd: Pick["crowd"]; benefit?: string; special?: string; stay: number; score: number };

/** 후보를 서버가 가진 가게 자료로 다시 만든다(화면이 보낸 것은 가게 번호와 머무는 시간뿐) */
function candidates(req: RecReq): Cand[] {
  const ev = getEvents().find((e) => e.id === req.eventId);
  const f = getForecasts().forecasts.find((x) => x.eventId === req.eventId);
  if (!ev || !f) return [];
  const i0 = Math.max(0, f.outflow.findIndex((o) => o.offset === 0));
  const shops = new Map(getAllShopItems().map((s) => [s.id, s]));
  const out: Cand[] = [];
  for (const c of req.cands) {
    const s = shops.get(c.id);
    if (!s || venueOf(s)!==ev.venue) continue;
    if (req.age==="10" && (req.want==="drink" || ["치킨·호프","주점"].includes(s.category) || /주류|맥주|소주|와인|하이볼|칵테일|막걸리/.test([s.mainMenu?.name,s.seed.specialMenu,s.seed.ticketSet].join(" ")))) continue;
    const inc = Math.max(0, Math.round(f.hourly?.[s.dong]?.[i0] ?? 0));
    // 공연장 앞 동네는 도착이 한꺼번에 몰린다. 길목 역은 대부분 지나가므로 그 동네에 '도착'하는 증가분으로 본다
    const crowd: Pick["crowd"] = f.hourly?.[s.dong]?.[i0] == null ? "미확인" : inc >= 80 ? "붐빔" : inc >= 30 ? "보통" : "한산";
    const stay = Math.max(0, Math.min(300, Math.round(c.stay)));
    let score = 0;
    if (WANT_CATS[req.want].includes(s.category)) score += 3;
    if (AGE_CATS[req.age].includes(s.category)) score += 1.5;
    score += crowd === "한산" ? 2.5 : crowd === "보통" ? 1 : 0;
    if (s.via) score += 1;
    if (stay >= NEED[req.want]) score += 2; else score -= 3;
    if (s.seed.ticketSet) score += 1;
    if (req.party >= 3 && ["고기구이", "치킨·호프", "주점", "한식", "중식"].includes(s.category)) score += 0.5;
    out.push({
      id: s.id, name: s.name, category: s.category, menu: s.mainMenu ? `${s.mainMenu.name} ${s.mainMenu.price}` : s.category,
      where: s.via ? `${s.via.station}역 근처(공연장에서 지하철 포함 ${s.via.travelMin}분, 귀갓길)` : `${ev.venue} 근처 ${s.dongName}(걸어서 ${s.walkMinFromVenue}분)`,
      via: !!s.via, inc, crowd, benefit: s.seed.registered ? s.seed.ticketSet : undefined, special: s.seed.registered ? s.seed.specialMenu : undefined, stay, score,
    });
  }
  return out.sort((a, b) => b.score - a.score || b.stay - a.stay);
}

/** 모델을 못 쓸 때의 추천: 같은 점수표로 고르고 이유를 정해진 문장으로 붙인다 */
function byRule(req: RecReq, cs: Cand[]): RecRes {
  const picks: Cand[] = [];
  for (const c of cs) { if (picks.length < 3 && !picks.some((p) => p.category === c.category && p.via === c.via)) picks.push(c); }
  for (const c of cs) { if (picks.length < 3 && !picks.includes(c)) picks.push(c); }
  const first = picks[0];
  return {
    source: "rule",
    route: first ? first.where : "",
    picks: picks.map((c) => ({ id: c.id, crowd: c.crowd, reason: [WANT_CATS[req.want].includes(c.category) ? `${WANT_LABEL[req.want]}에 맞는 ${c.category}` : c.category, `${c.stay}분 머물 수 있음`, c.benefit ? `티켓 혜택 ${c.benefit}` : c.crowd === "한산" ? "덜 붐비는 동네" : ""].filter(Boolean).join(" · ") })),
  };
}

/** 같은 조건이면 저장해 둔 답을 쓴다. 실패하면 예외를 던져 저장하지 않는다 */
async function askModel(payload: string): Promise<{ route: string; picks: { id: string; reason: string }[] }> {
  "use cache";
  cacheLife("hours");
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("no key");
  const { req, cs } = JSON.parse(payload) as { req: RecReq; cs: Cand[] };
  const system = [
    "당신은 서울의 공연이 끝난 뒤 관객이 집에 가는 길에 들를 가게를 골라 주는 안내자입니다.",
    "주어진 후보 가운데 3곳만 고릅니다. 후보에 없는 가게나 사실은 쓰지 않습니다.",
    "기준: ① 관객이 먹고 싶은 것 ② 공연장 앞처럼 붐비는 곳보다 귀갓길에서 덜 붐비는 곳 ③ 머물 수 있는 시간이 넉넉한 곳 ④ 나이대와 인원에 어울리는 곳 ⑤ 티켓 혜택.",
    "서로 다른 성격의 가게를 섞어 고릅니다. 이유는 가게마다 40자 안쪽의 쉬운 우리말 한 문장으로, 후보에 적힌 숫자만 씁니다. 과장하지 않습니다.",
    'JSON으로만 답합니다: {"route": "왜 이 길을 권하는지 45자 안쪽 한 문장", "picks": [{"id": "후보 id", "reason": "이유"}]}',
  ].join("\n");
  const user = JSON.stringify({
    관객: { 나이대: AGE_LABEL[req.age], 인원: `${req.party}명`, 먹고_싶은_것: WANT_LABEL[req.want], 집_가는_곳: req.home },
    후보: cs.map((c) => ({ id: c.id, 이름: c.name, 업종: c.category, 대표메뉴: c.menu, 위치: c.where, 예상_혼잡: c.crowd==="미확인"?"미확인":`${c.crowd}(그 동네 도착 +${c.inc}건)`, 머물_수_있는_시간: `${c.stay}분`, 그날_한정: c.special, 티켓_혜택: c.benefit })),
  });
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: process.env.OPENAI_MODEL || "gpt-6.1-terra", response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
  });
  if (!res.ok) throw new Error(`model ${res.status}`);
  const d = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const parsed = JSON.parse(d.choices?.[0]?.message?.content ?? "{}") as { route?: unknown; picks?: unknown };
  const ids = new Set(cs.map((c) => c.id));
  const picks = (Array.isArray(parsed.picks) ? parsed.picks : []).filter((p): p is { id: string; reason: string } => !!p && typeof p.id === "string" && typeof p.reason === "string" && ids.has(p.id)).slice(0, 3).map((p) => ({ id: p.id, reason: p.reason.slice(0, 80) }));
  if (picks.length === 0) throw new Error("empty");
  return { route: typeof parsed.route === "string" ? parsed.route.slice(0, 90) : "", picks };
}

/** 한 서버가 한 시간에 모델을 부르는 횟수 상한(접속이 몰려도 비용이 튀지 않게). 넘으면 점수표 추천으로 답한다 */
const LIMIT = 400;
let windowStart = 0, calls = 0;

export async function recommend(req: RecReq): Promise<RecRes> {
  const cs = candidates(req);
  if (cs.length === 0) return { source: "rule", route: "", picks: [] };
  const top = cs.slice(0, 12);
  const rule = byRule(req, top);
  const now = Date.now();
  if (now - windowStart > 3600e3) { windowStart = now; calls = 0; }
  if (req.age==="10" || !process.env.OPENAI_API_KEY || calls >= LIMIT) return rule;
  calls++;
  try {
    const norm: RecReq = { ...req, cands: [] };
    const a = await askModel(JSON.stringify({ req: norm, cs: top }));
    const by = new Map(top.map((c) => [c.id, c]));
    return { source: "ai", route: a.route || rule.route, picks: a.picks.map((p) => ({ ...p, crowd: by.get(p.id)!.crowd })) };
  } catch {
    return rule;
  }
}

/** 화면이 보낸 값을 정해진 형태로만 받아들인다 */
export function parseReq(x: unknown): RecReq | null {
  const o = x as Partial<RecReq> | null;
  if (!o || typeof o.eventId !== "string" || o.eventId.length > 40 || !Array.isArray(o.cands)) return null;
  if (o.age==="10" && o.want==="drink") return null;
  if (!AGES.includes(o.age as Age) || !WANTS.includes(o.want as Want)) return null;
  const cands = o.cands.slice(0, 60).filter((c): c is { id: string; stay: number } => !!c && typeof c.id === "string" && c.id.length <= 16 && typeof c.stay === "number" && Number.isFinite(c.stay));
  const home = typeof o.home === "string" ? o.home.replace(/[^가-힣A-Za-z0-9·() ]/g, "").slice(0, 20) : "";
  return { eventId: o.eventId, home, party: Math.max(1, Math.min(4, Math.round(Number(o.party) || 2))), age: o.age as Age, want: o.want as Want, cands };
}
