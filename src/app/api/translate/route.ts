import { parseReq, translate } from "@/lib/translate";

/** 화면 글 번역(사전에 없는 글만 온다). 키는 서버에만 있고, 실패하면 빈 결과를 돌려 화면은 우리말 그대로 둔다 */
export async function POST(req: Request) {
  let body: unknown;
  try { body = await req.json(); } catch { return Response.json({ error: "bad request" }, { status: 400 }); }
  const q = parseReq(body);
  if (!q) return Response.json({ error: "bad request" }, { status: 400 });
  return Response.json({ t: await translate(q.lang, q.texts) });
}
