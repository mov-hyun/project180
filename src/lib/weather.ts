import "server-only";
import fs from "node:fs";
import path from "node:path";
import { cacheLife } from "next/cache";

/** 기상청 단기예보 한 시각의 값. sky 1 맑음·3 구름많음·4 흐림 / pty 0 없음·1 비·2 비나 눈·3 눈·4 소나기 */
export type Wx = { sky: number; pty: number; tmp: number; pop: number; pcp?: string };
export type WeatherFile = { base: string; source: string; venues: Record<string, Record<string, Wx>> };

/** 공연장이 있는 동네의 기상청 격자 */
const GRID: Record<string, [number, number]> = { "KSPO DOME": [62, 126], "고척스카이돔": [58, 125] };
const BASES = [2, 5, 8, 11, 14, 17, 20, 23];
const pad = (n: number) => String(n).padStart(2, "0");

/** 지금(한국 시각)보다 15분 이상 전에 발표된 가장 최근 발표 시각 */
function latestBase(nowMs: number) {
  const k = new Date(nowMs + 9 * 3600e3 - 15 * 60e3);
  let d = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()));
  let h = [...BASES].reverse().find((b) => b <= k.getUTCHours());
  if (h === undefined) { d = new Date(d.getTime() - 86400e3); h = 23; }
  return { date: `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`, time: `${pad(h)}00` };
}

function snapshot(): WeatherFile {
  try { return JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "data", "weather.json"), "utf-8")) as WeatherFile; }
  catch { return { base: "", source: "기상청 단기예보", venues: {} }; }
}

type Item = { category: string; fcstDate: string; fcstTime: string; fcstValue: string };

/** 기상청 단기예보를 한 시간에 한 번만 받아 온다. 방문자가 몰려도 공연장마다 시간당 한두 번만 부른다. 실패하면 저장해 둔 값을 쓴다. */
export async function getWeather(): Promise<WeatherFile> {
  "use cache";
  cacheLife("hours");
  const key = process.env.WEATHER_API_KEY;
  if (!key) return snapshot();
  const base = latestBase(Date.now());
  const out: WeatherFile = { base: `${base.date}${base.time.slice(0, 2)}`, source: "기상청 단기예보", venues: {} };
  try {
    for (const [venue, [nx, ny]] of Object.entries(GRID)) {
      const hours: Record<string, Partial<Wx>> = {};
      for (let page = 1; page <= 2; page++) {
        const q = new URLSearchParams({ authKey: key, numOfRows: "1000", pageNo: String(page), dataType: "JSON", base_date: base.date, base_time: base.time, nx: String(nx), ny: String(ny) });
        const res = await fetch(`https://apihub.kma.go.kr/api/typ02/openApi/VilageFcstInfoService_2.0/getVilageFcst?${q}`, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error("weather");
        const body = (await res.json())?.response?.body;
        const items: Item[] = body?.items?.item ?? [];
        for (const it of items) {
          const hh = Number(it.fcstTime.slice(0, 2));
          if (hh > 1 && hh < 16) continue;   // 공연이 끝나는 저녁·밤 시간만 남긴다
          const slot = (hours[`${it.fcstDate}${pad(hh)}`] ??= {});
          if (it.category === "SKY") slot.sky = Number(it.fcstValue);
          else if (it.category === "PTY") slot.pty = Number(it.fcstValue);
          else if (it.category === "TMP") slot.tmp = Number(it.fcstValue);
          else if (it.category === "POP") slot.pop = Number(it.fcstValue);
          else if (it.category === "PCP" && it.fcstValue !== "강수없음") slot.pcp = it.fcstValue;
        }
        if (!body || page * 1000 >= Number(body.totalCount ?? 0)) break;
      }
      out.venues[venue] = Object.fromEntries(Object.entries(hours).filter(([, v]) => v.sky !== undefined && v.tmp !== undefined).map(([k, v]) => [k, { pty: 0, pop: 0, ...v } as Wx]));
    }
    return Object.values(out.venues).some((v) => Object.keys(v).length) ? out : snapshot();
  } catch {
    return snapshot();
  }
}
