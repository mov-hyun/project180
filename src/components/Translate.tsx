"use client";
import { useEffect, useSyncExternalStore } from "react";

import {extraCopy} from "@/lib/audienceCopy";
const LANGS = [["ko", "🇰🇷", "한국어"], ["en", "🇺🇸", "English"], ["zh", "🇨🇳", "中文"], ["ja", "🇯🇵", "日本語"], ["es", "🇪🇸", "Español"]] as const;
const KEY = "p180:lang";
const HANGUL = /[가-힣]/;
const NUM = /\d[\d,.:]*\d|\d/g;
// 탭마다 따로 정해 둔 값(sessionStorage)이 있으면 그것을 먼저 쓴다
const read = () => { try { return sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY) ?? "ko"; } catch { return "ko"; } };
const sub = (f: () => void) => { window.addEventListener("p180:lang", f); window.addEventListener("storage", f); return () => { window.removeEventListener("p180:lang", f); window.removeEventListener("storage", f); }; };

let booted = false;
/** 글 조각 → 사전 열쇠(숫자는 {0} 자리표로). 앞뒤 공백은 그대로 둔다 */
function split(s: string) {
  const lead = s.match(/^\s*/)![0], trail = s.match(/\s*$/)![0], nums: string[] = [];
  const key = s.trim().replace(NUM, (m) => { nums.push(m); return `{${nums.length - 1}}`; });
  return { lead, trail, nums, key };
}

/** 화면에 보이는 우리말 글을 고른 언어로 바꿔 끼운다. 사전 파일에 없는 글만 서버에 물어본다 */
export default function Translate() {
  const lang = useSyncExternalStore(sub, read, () => "ko");
  useEffect(() => {
    document.documentElement.lang = lang;
    const orig = new WeakMap<Text, string>(), applied = new WeakMap<Text, string>();
    const dict = new Map<string, string>(), asked = new Set<string>();
    let alive = true, timer = 0;
    const nodes = () => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => { const p = n.parentElement; return !p || p.closest("script,style,noscript,[data-no-tr],.maplibregl-ctrl-attrib") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; },
      });
      const out: Text[] = [];
      for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n as Text);
      return out;
    };
    // 사전에 없는 글은 40개씩 묶어 한꺼번에(동시에 네 묶음까지) 물어본다
    const ask = async (keys: string[]) => {
      const parts: string[][] = [];
      for (let i = 0; i < keys.length; i += 40) parts.push(keys.slice(i, i + 40));
      const run = async () => {
        for (let part = parts.shift(); part; part = parts.shift()) {
          try {
            const r = await fetch("/api/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lang, texts: part }) });
            const d = (await r.json()) as { t?: Record<string, string> };
            for (const [k, v] of Object.entries(d.t ?? {})) dict.set(k, v);
          } catch { /* 우리말 그대로 */ }
          if (!alive) return;
          apply();
        }
      };
      await Promise.all([run(), run(), run(), run()]);
    };
    const apply = () => {
      const miss: string[] = [];
      for (const n of nodes()) {
        const cur = n.nodeValue ?? "";
        let src = cur;
        if (applied.get(n) === cur) src = orig.get(n) ?? cur; else { applied.delete(n); orig.set(n, cur); }
        if (!HANGUL.test(src)) continue;
        const { lead, trail, nums, key } = split(src);
        const t = dict.get(key);
        if (t === undefined) { if (!asked.has(key) && key.length <= 240) { asked.add(key); miss.push(key); } continue; }
        const val = lead + t.replace(/\{(\d+)\}/g, (_, i) => nums[Number(i)] ?? "") + trail;
        if (cur !== val) { n.nodeValue = val; applied.set(n, val); }
      }
      // 입력 칸의 안내 글
      for (const el of document.querySelectorAll<HTMLInputElement>("input[placeholder]")) {
        const cur = el.placeholder;
        let src = cur;
        if (el.dataset.trTo === cur) src = el.dataset.trFrom ?? cur; else { delete el.dataset.trTo; el.dataset.trFrom = cur; }
        if (!HANGUL.test(src)) continue;
        const { nums, key } = split(src);
        const t = dict.get(key);
        if (t === undefined) { if (!asked.has(key)) { asked.add(key); miss.push(key); } continue; }
        const val = t.replace(/\{(\d+)\}/g, (_, i) => nums[Number(i)] ?? "");
        if (cur !== val) { el.placeholder = val; el.dataset.trTo = val; }
      }
      if (miss.length) void ask(miss);
    };
    if (lang === "ko") { booted = true; return; }
    const later = () => { window.clearTimeout(timer); timer = window.setTimeout(apply, 120); };
    const mo = new MutationObserver(later);
    const start = () => fetch(`/data/i18n/${lang}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((d: Record<string, string>) => {
      if (!alive) return;
      for (const [k, v] of Object.entries({...d,...extraCopy[lang]})) dict.set(k, v);
      apply();
      mo.observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    // 처음 열 때는 화면이 다 살아난 뒤에 바꾼다(그 전에 글을 바꾸면 화면을 다시 그리게 된다). 국기를 눌렀을 때는 바로
    let boot = 0;
    const go = () => { boot = window.setTimeout(start, 500); };
    if (booted) void start(); else if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
    booted = true;
    return () => {
      alive = false; window.clearTimeout(timer); window.clearTimeout(boot); window.removeEventListener("load", go); mo.disconnect();
      // 우리말로 되돌린다
      for (const n of nodes()) if (applied.get(n) === n.nodeValue && orig.has(n)) n.nodeValue = orig.get(n)!;
      for (const el of document.querySelectorAll<HTMLInputElement>("input[data-tr-to]")) { if (el.placeholder === el.dataset.trTo && el.dataset.trFrom) el.placeholder = el.dataset.trFrom; delete el.dataset.trTo; }
    };
  }, [lang]);
  return (
    <div data-no-tr role="group" aria-label="Language" className="flex basis-full items-center justify-end gap-0.5 sm:basis-auto">
      {LANGS.map(([k, flag, name]) => (
        <button key={k} type="button" aria-pressed={lang === k} aria-label={name} title={name} onClick={() => { try { if(sessionStorage.getItem(KEY)) sessionStorage.setItem(KEY,k); else localStorage.setItem(KEY, k); } catch { /* 저장이 막힌 브라우저 */ } window.dispatchEvent(new Event("p180:lang")); }}
          className={`flex h-8 w-8 items-center justify-center rounded-full text-[18px] leading-none ${lang === k ? "bg-white ring-2 ring-navy" : "opacity-60 hover:opacity-100"}`}>{flag}</button>
      ))}
    </div>
  );
}
