import { getWeather } from "@/lib/weather";

/** 공연장 저녁 시간대 날씨(기상청 단기예보). 서버에서 한 시간 단위로 저장해 두고 내려 준다. */
export async function GET() {
  return Response.json(await getWeather());
}
