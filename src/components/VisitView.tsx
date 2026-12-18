"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { kDate } from "@/lib/calc";
import { actions, useMounted, useStore } from "@/lib/store";
import { Hechi } from "./ui";

type E = { id: string; artist: string; date: string; weekday: string; game?: boolean };
type S = { id: string; name: string; category: string; dong: string; dongName: string; ticket?: string };
export default function VisitView({ events, shops }: { events: E[]; shops: S[] }) {
  const sp = useSearchParams();
  const st = useStore();
  const mounted = useMounted();
  const shop = shops.find((s) => s.id === sp.get("s"));
  const ev = events.find((e) => e.id === sp.get("e"));
  const [res, setRes] = useState<"linked" | "walkin" | "duplicate" | null>(null);
  if (!shop || !ev) return <div className="card mx-auto max-w-md p-6 text-center"><p className="text-[17px] font-extrabold">QR을 읽지 못했습니다</p><p className="mt-1 text-ink-2">가게의 QR을 다시 찍어 주세요.</p><Link href="/" className="btn btn-ghost mt-5 w-full">처음으로</Link></div>;
  const sel = st.sels.find((x) => x.eventId === ev.id && x.shopId === shop.id);
  const already = mounted && st.visits.some((v) => v.eventId === ev.id && v.shopId === shop.id);
  const done = res ?? (already ? "duplicate" : null);
  const reg = mounted ? st.regs.find((r) => r.eventId === ev.id && r.shopId === shop.id) : undefined;
  const ticket = reg ? reg.ticketSet || undefined : shop.ticket;
  return (
    <div className="mx-auto max-w-md">
      <div className="card p-7 text-center">
        <p className="text-[14px] font-bold text-ink-2">{kDate(ev.date, ev.weekday)} {ev.artist}{ev.game ? "" : " 공연"}</p>
        <h1 className="mt-1 text-[25px] font-extrabold tracking-tight">{shop.name}</h1>
        <p className="text-[14px] text-ink-3">{shop.category} · {shop.dongName} · 가상 상점</p>
        {ticket && <p className="mt-4 rounded-2xl bg-tint px-4 py-3 text-[14px] leading-6 text-ink-2">오늘 {ev.game ? "경기" : "공연"} 티켓을 사장님께 보여 주세요<br /><b className="text-[16px] text-navy">{ticket}</b></p>}
        {!done ? (
          <>
            <p className="mt-6 text-[15px] font-semibold">{mounted && sel ? <>미리 고르신 가게입니다<br /><b className="num text-[22px] tracking-[0.18em]">{sel.code}</b></> : "미리 고르지 않고 오셨네요. 그래도 괜찮습니다."}</p>
            <button type="button" className="btn btn-accent mt-5 min-h-[64px] w-full text-[17px]" onClick={() => { setRes(actions.visit(ev.id, shop.id).kind); actions.set({ eventId: ev.id, shopId: shop.id, dong: shop.dong }); }}>왔어요 — 방문 확인</button>
          </>
        ) : (
          <div className="rise mt-6" role="status">
            <Hechi pose="heart" h={150} className="mx-auto" />
            <p className="mt-3 text-[20px] font-extrabold">{done === "duplicate" ? "이미 확인된 방문입니다" : "방문이 확인됐습니다"}</p>
            <p className="mt-1 text-[15px] leading-7 text-ink-2">{done === "linked" ? `미리 고른 관객이 실제로 온 것으로 기록했습니다. QR 확인 1건 · 일행 ${sel?.people ?? 1}명.` : done === "walkin" ? "지나가다 들른 방문으로 기록했습니다." : "같은 방문은 한 번만 셉니다."}</p>
          </div>
        )}
      </div>
      {done && (
        <div className="mt-4 grid gap-2">
          <Link href="/report" className="btn btn-primary">다음 날 리포트에서 보기 →</Link>
          <Link href="/merchant#qr" className="btn btn-ghost">사장님 화면에서 숫자 확인</Link>
        </div>
      )}
      <p className="mt-5 text-[13px] leading-6 text-ink-3">시연에서는 이 기기에만 기록됩니다. 실제 운영에서는 한 번 쓰면 사라지는 방문 코드로 중복을 막습니다.</p>
    </div>
  );
}
