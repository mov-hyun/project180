import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";

/** 화면 글을 옮길 언어. 화면의 우리말 조각(숫자는 {0} 같은 자리표로 바꾼 것)을 받아 옮긴다 */
export const LANGS = { en: "English", zh: "Simplified Chinese", ja: "Japanese", es: "Spanish" } as const;
export type Lang = keyof typeof LANGS;
const HANGUL = /[가-힣]/;
const mem = new Map<string, string>();
/** 한 서버가 한 시간에 모델을 부르는 횟수 상한 */
const LIMIT = process.env.NODE_ENV === "development" ? 5000 : 240;
let used = { h: -1, n: 0 };
function spend() {
  const h = Math.floor(Date.now() / 3600000);
  if (used.h !== h) used = { h, n: 0 };
  return ++used.n <= LIMIT;
}
const slots = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join();

export function parseReq(body: unknown): { lang: Lang; texts: string[] } | null {
  const b = body as { lang?: unknown; texts?: unknown };
  if (typeof b?.lang !== "string" || !(b.lang in LANGS) || !Array.isArray(b.texts)) return null;
  const texts = [...new Set(b.texts.filter((t): t is string => typeof t === "string" && t.length > 0 && t.length <= 240 && HANGUL.test(t)))].slice(0, 40);
  return texts.length ? { lang: b.lang as Lang, texts } : null;
}

async function ask(lang: Lang, texts: string[]): Promise<Record<string, string>> {
  const key = process.env.OPENAI_API_KEY;
  if (!key || !spend()) return {};
  const system = [
    `You translate short Korean UI strings into ${LANGS[lang]} for a Seoul web service. The service forecasts which neighbourhoods concert or baseball audiences move to after an event ends, lets shop owners prepare (late opening, discounts), and lets audiences pick a restaurant on their way home before the last train.`,
    "Rules: keep tokens like {0}, {1} exactly as they are, each exactly once (they stand for numbers or times). Keep it as short as a UI label. Many strings are fragments of a sentence: translate the fragment as it is, do not complete it.",
    "Romanise Korean station, neighbourhood and artist names (신도림 → Sindorim, 방이동 → Bangi-dong). Shop names like 'A 한식당' become 'Korean Restaurant A'. Do not add explanations.",
    'Answer with JSON only: {"t": ["...", ...]} with the same number of items in the same order as the input list.',
  ].join("\n");
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", signal: AbortSignal.timeout(25000),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: process.env.OPENAI_MODEL || "gpt-6.1-terra", response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: JSON.stringify(texts) }] }),
  });
  if (!res.ok) return {};
  const d = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const t = (JSON.parse(d.choices?.[0]?.message?.content ?? "{}") as { t?: unknown }).t;
  if (!Array.isArray(t) || t.length !== texts.length) return {};
  const out: Record<string, string> = {};
  texts.forEach((src, i) => { const v = t[i]; if (typeof v === "string" && v.trim() && v.length <= 600 && slots(v) === slots(src)) out[src] = v.trim(); });
  return out;
}

let writing: Promise<void> = Promise.resolve();
/** 개발 서버에서만: 옮긴 글을 사전 파일(public/data/i18n)에 모아, 배포본이 모델을 부르지 않고 바로 쓰게 한다 */
function keep(lang: Lang, add: Record<string, string>) {
  if (process.env.NODE_ENV !== "development" || !Object.keys(add).length) return;
  writing = writing.then(async () => {
    const f = path.join(process.cwd(), "public", "data", "i18n", `${lang}.json`);
    let cur: Record<string, string> = {};
    try { cur = JSON.parse(await fs.readFile(f, "utf8")); } catch { /* 첫 파일 */ }
    await fs.writeFile(f, JSON.stringify({ ...cur, ...add }));
  }).catch(() => {});
}

export async function translate(lang: Lang, texts: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const miss: string[] = [];
  for (const t of texts) { const hit = mem.get(`${lang}\n${t}`); if (hit) out[t] = hit; else miss.push(t); }
  if (miss.length) {
    let got: Record<string, string> = {};
    try { got = await ask(lang, miss); } catch { /* 실패하면 우리말 그대로 */ }
    for (const [k, v] of Object.entries(got)) { mem.set(`${lang}\n${k}`, v); out[k] = v; }
    keep(lang, got);
  }
  return out;
}
