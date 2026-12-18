import { getArrivals, LIVE_STATIONS } from "@/lib/subway";

/** 공연장 앞 역의 실시간 열차(서울시 지하철 실시간 도착정보). 관객이 누를 때만 부르고, 서버에서 4~10분 저장해 내려 준다. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const station = url.searchParams.get("station") ?? "";
  if (!(LIVE_STATIONS as readonly string[]).includes(station)) return Response.json({ error: "bad station" }, { status: 400 });
  const line = url.searchParams.get("line") ?? "";
  try { return Response.json(await getArrivals(station, /^[1-9]$/.test(line) ? line : "")); }
  catch { return Response.json({ station, at: "", trains: [] }); }
}
