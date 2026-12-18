"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { actions, isPersistent, useMounted } from "@/lib/store";
import { Icon } from "./ui";
import Translate from "./Translate";
import { Logo, NightCity, NightSky, ThemeToggle } from "./Theme";

const TABS = [
  { href: "/", label: "예보", icon: "forecast" },
  { href: "/merchant", label: "사장님", icon: "shop" },
  { href: "/audience", label: "관객", icon: "audience" },
  { href: "/report", label: "리포트", icon: "report" },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const mounted = useMounted();
  const isOn = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <div className="relative isolate mx-auto min-h-dvh max-w-5xl">
      <NightCity />
      <NightSky />
      <header className="no-print masthead flex items-center justify-between gap-2 px-4 pt-3">
        <Link href="/" aria-label="프로젝트180 첫 화면" className="shrink-0"><Logo /></Link>
        <nav className="hidden items-center gap-1 lg:flex" aria-label="역할 전환">
          {TABS.map((t) => (
            <Link key={t.href} href={t.href} aria-current={isOn(t.href) ? "page" : undefined}
              className={`flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-extrabold ${isOn(t.href) ? "bg-night-3 text-ink" : "text-ink-3 hover:bg-night-3"}`}>
              <Icon name={t.icon} size={24} />{t.label}
            </Link>
          ))}
        </nav>
        <nav className="flex flex-wrap items-center justify-end gap-x-2 text-[13px] font-semibold text-ink-3">
          <Link href="/policy" className={`py-2.5 ${path === "/policy" ? "text-navy underline" : ""}`}>사업 모델</Link>
          <Link href="/data" className={`py-2.5 ${path === "/data" ? "text-navy underline" : ""}`}>데이터 출처</Link>
          <ThemeToggle />
          <Translate />
        </nav>
      </header>
      {mounted && !isPersistent() && <p className="no-print mx-5 mt-3 rounded-xl bg-tint px-4 py-2 text-[13px] text-ink">이 브라우저는 저장이 막혀 있어, 새로고침하면 입력한 내용이 사라집니다.</p>}
      <main className="px-4 sm:px-5 pb-10 pt-4">{children}</main>
      <footer className="no-print px-5 pb-28 pt-6 text-[12px] leading-6 text-ink-3 lg:pb-10">
        <p>출처: 서울 열린데이터광장 — 수도권 생활이동(서울특별시·KT, 서울시 통신데이터), 첫차·막차 정보(서울교통공사), 음식점 인허가(송파구), 상권분석서비스 추정매출. <Link href="/data" className="underline">수집 기간과 한계</Link></p>
        <p className="mt-1">해치 캐릭터 © 서울특별시. 「해치 &amp; 소울프렌즈 캐릭터 가이드라인 V1.1」의 공식 그림을 바꾸지 않고 썼으며, 이 화면은 서울시 공식 서비스가 아닌 해커톤 출품작입니다.</p>
        <p className="mt-1">가게 이름과 등록·선택·방문 숫자는 <b className="text-ink-2">시연용 가상 데이터</b>이며, 입력한 내용은 이 기기에만 저장됩니다. <button type="button" className="underline" onClick={() => { if (window.confirm("이 기기에 저장된 시연 기록(등록·선택·방문)을 모두 지울까요?")) actions.reset(); }}>시연 기록 지우기</button></p>
        <p className="mt-1">프로젝트180 · 2026 서울 야간경제 활성화 해커톤</p>
      </footer>
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line/70 bg-night-2/90 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="역할 전환">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={isOn(t.href) ? "page" : undefined} className={`flex min-h-[64px] flex-col items-center justify-center gap-0.5 ${isOn(t.href) ? "text-ink" : "text-ink-3"}`}>
            <span className="flex h-9 w-14 items-center justify-center"><Icon name={t.icon} size={30} className={isOn(t.href) ? "" : "opacity-60 grayscale"} /></span>
            <span className={`text-[12px] leading-4 ${isOn(t.href) ? "font-extrabold" : "font-semibold"}`}>{t.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
