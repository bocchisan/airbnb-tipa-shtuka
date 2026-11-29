import type { Metadata, Viewport } from "next";
import { OfflineBanner } from "@/components/Offline";
import { I18nProvider } from "@/i18n/client";
import { DIR } from "@/i18n/config";
import { getLocale } from "@/i18n/server";
import { SITE_NAME } from "@/lib/format";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const he = (await getLocale()) === "he";
  return {
    title: SITE_NAME,
    description: he
      ? "עוזרים לבית קרוב אליך: ניקיון, בישול, קניות, ליווי ותיקונים קטנים"
      : "Помощники по дому рядом с вами: уборка, готовка, покупки, сопровождение, мелкий ремонт",
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir={DIR[locale]}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* Inter для латиницы и кириллицы, Rubik — для иврита */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Rubik:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <I18nProvider locale={locale}>
          <OfflineBanner />
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
