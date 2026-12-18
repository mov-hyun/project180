import { parseReq, recommend } from "@/lib/recommend";

/** 관객 화면의 AI 추천: 가게 번호·머무는 시간·정해진 선택지만 받아, 서버가 가진 가게·예보 자료로 추천을 만든다. */
export async function POST(request: Request) {
  let body: unknown = null;
  try { body = await request.json(); } catch { /* 형식이 틀리면 아래에서 400 */ }
  const req = parseReq(body);
  if (!req) return Response.json({ error: "bad request" }, { status: 400 });
  return Response.json(await recommend(req));
}
