import type { Metadata, Viewport } from "next";
import { OfflineBanner } from "@/components/Offline";
import { SITE_NAME } from "@/lib/format";
import "./globals.css";

export const metadata: Metadata = {
  title: SITE_NAME,
  description: "Помощники по дому рядом с вами: уборка, готовка, покупки, сопровождение, мелкий ремонт",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" dir="ltr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <OfflineBanner />
        {children}
      </body>
    </html>
  );
}
