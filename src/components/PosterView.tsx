"use client";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useMounted } from "@/lib/store";

export default function PosterView({ shops,events }: { shops: { id: string; name: string;venue:string }[];events:{id:string;venue:string;date:string;artist:string;start:string}[] }) {
  const sp = useSearchParams();
  const mounted = useMounted();
  const shop = shops.find((s) => s.id === sp.get("s"));
  const e = sp.get("e") ?? "";
  const ev = events.find(x=>x.id===e && x.venue===shop?.venue);
  if (!shop||!ev) return <p className="card p-4 text-[14px]">가게 정보를 찾을 수 없습니다.</p>;
  const url = mounted ? `${window.location.origin}/visit?s=${shop.id}&e=${e}` : "";
  return (
    <div className="mx-auto max-w-md text-center">
      <div className="card p-8">
        <p className="text-[14px] font-bold text-navy">공연 보고 오셨어요?</p>
        <h1 className="mt-1 text-3xl font-extrabold">{shop.name}</h1>
        <p className="mt-2 text-[15px] text-ink-2">{ev.artist} · {ev.date} {ev.start}<br/>{ev.venue}<br/>QR을 찍고 ‘왔어요’를 눌러 주세요</p>
        <div className="mx-auto mt-6 max-w-full inline-block [&>svg]:max-w-full [&>svg]:h-auto rounded-2xl bg-white p-4">{mounted && <QRCodeSVG value={url} size={240} level="M" />}</div>
        <p className="mt-6 text-lg font-extrabold">프로젝트<span className="text-navy">180</span></p>
        <p className="text-[13px] text-ink-3">공연일 골목 예보 · 시연용 포스터</p>
      </div>
      <button type="button" className="btn btn-primary no-print mt-4 w-full" onClick={() => window.print()}>인쇄하기</button>
    </div>
  );
}
