import type { Metadata, Viewport } from "next";
import "./globals.css";
import Shell from "@/components/Shell";
import { THEME_BOOT } from "@/lib/theme";

export const metadata: Metadata = {
  title: "프로젝트180 — 공연 사흘 전 골목 예보",
  description: "공연 사흘 전, 관객이 몰릴 골목과 시간을 상인에게 예보합니다.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
