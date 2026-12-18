import "server-only";
import { cacheLife } from "next/cache";

export type Train = { line: string; to: string; msg: string; sec: number; last: boolean };
export type Arrivals = { station: string; at: string; trains: Train[] };
/** 공연장 앞 역만 받는다(아무 역이나 물어 호출 수가 늘지 않게) */
export const LIVE_STATIONS = ["올림픽공원", "방이", "몽촌토성", "한성백제", "송파나루", "잠실", "구일", "개봉"] as const;
/** 같은 역이 노선에 따라 다른 이름으로 실려 있는 경우(5호선 올림픽공원) */
const NAME_BY_LINE: Record<string, Record<string, string>> = { "올림픽공원": { "5": "올림픽공원(한국체대)" } };
const LINE: Record<string, string> = { "1001": "1호선", "1002": "2호선", "1005": "5호선", "1008": "8호선", "1009": "9호선" };

/** 하루(한국 날짜) 호출 상한: 넘으면 그날은 실시간 목록을 숨긴다. 서버 한 대 기준의 어림값이다 */
const DAILY_LIMIT = 120;
let day = "", used = 0;
function spend(n: number) {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  if (today !== day) { day = today; used = 0; }
  if (used + n > DAILY_LIMIT) throw new Error("daily limit");
  used += n;
}

type Row = { subwayId?: string; trainLineNm?: string; arvlMsg2?: string; barvlDt?: string; lstcarAt?: string; recptnDt?: string };

/** 서울시 지하철 실시간 도착정보. 관객이 누를 때만, 그것도 역·노선마다 4~10분에 한 번만 받아 방문자 모두에게 같은 값을 내려 준다. 실패하면 저장하지 않는다 */
export async function getArrivals(station: string, line = ""): Promise<Arrivals> {
  "use cache";
  cacheLife({ stale: 0, revalidate: 240, expire: 600 });
  const key = process.env.SUBWAY_API_KEY;
  if (!key) throw new Error("no key");
  // 한 번에 한 건만 부른다
  spend(1);
  const name = NAME_BY_LINE[station]?.[line] ?? station;
  const res = await fetch(`http://swopenAPI.seoul.go.kr/api/subway/${key}/json/realtimeStationArrival/0/16/${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error("subway");
  const rows: Row[] = ((await res.json()) as { realtimeArrivalList?: Row[] }).realtimeArrivalList ?? [];
  const trains = rows.map((r) => ({
    line: LINE[r.subwayId ?? ""] ?? "지하철", to: (r.trainLineNm ?? "").replace(/\(한국체대\)/g, "").replace(/\s+/g, " ").slice(0, 40), msg: (r.arvlMsg2 ?? "").slice(0, 30),
    sec: Number(r.barvlDt) || 0, last: r.lstcarAt === "1",
  })).filter((t) => t.to).sort((a, b) => (a.sec || 9999) - (b.sec || 9999)).slice(0, 24);
  return { station, at: (rows[0]?.recptnDt ?? "").slice(11, 16), trains };
}
