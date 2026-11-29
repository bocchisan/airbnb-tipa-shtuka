import { INTL, type Locale } from "@/i18n/config";
import common from "@/i18n/dict/common";
import type { Category, Service, Unit } from "./types";

export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME || "[НАЗВАНИЕ]";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "";

export const CATEGORY_KEYS: Category[] = ["clean", "cook", "shop", "escort", "fix"];
export const UNIT_KEYS: Unit[] = ["hour", "once", "deal"];

/** «050-123-4567» → «972501234567». null, если номер не похож на израильский мобильный. */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("972")) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  if (!/^5\d{8}$/.test(d)) return null;
  return "972" + d;
}

/** «972501234567» → «050-123-4567» */
export function prettyPhone(e164: string | null | undefined): string {
  if (!e164) return "";
  const d = e164.replace(/\D/g, "").replace(/^972/, "0");
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : d;
}

/** 4.9 → «4,9» по-русски, «4.9» на иврите. */
export function rating(r: number | null | undefined, locale: Locale): string {
  return r == null ? "" : new Intl.NumberFormat(INTL[locale], { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(r));
}

export function servicePrice(s: Pick<Service, "unit" | "price" | "price_from">, locale: Locale): string {
  const t = common[locale];
  if (s.unit === "deal" || s.price == null) return t.deal;
  const p = `${s.price_from ? t.from : ""}${s.price} ₪`;
  return s.unit === "hour" ? `${p} ${t.perHour}` : p;
}

/** Самая низкая цена среди услуг, для строки поиска. */
export function minPrice(services: Service[]): number | null {
  const prices = services.filter((s) => s.unit !== "deal" && s.price != null).map((s) => s.price!);
  return prices.length ? Math.min(...prices) : null;
}

/** «47 оплат · ★ 4,9» или «Новый помощник». */
export function statLine(paid: number, r: number | null, locale: Locale): string {
  const t = common[locale];
  if (!paid) return t.newHelper;
  return r != null ? `${t.payments(paid)} · ★ ${rating(r, locale)}` : t.payments(paid);
}

/** Название города на языке страницы. */
export function cityName(
  c: { name_ru?: string | null; name_he?: string | null; city_ru?: string | null; city_he?: string | null } | null | undefined,
  locale: Locale,
): string {
  if (!c) return "";
  const ru = c.name_ru ?? c.city_ru ?? "";
  const he = c.name_he ?? c.city_he ?? "";
  return (locale === "he" ? he : ru) || ru || he;
}

export function publicUrl(bucket: "avatars" | "works" | "videos", path: string | null | undefined): string | null {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;
}

export function whatsappLink(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

/** Мягкие цвета для кружков с буквой, как в макете. */
const TINTS = [
  ["#EAF3F0", "#0F5C4C"],
  ["#F4EEE6", "#7A4B12"],
  ["#E9EEF7", "#24457A"],
  ["#F3EAF2", "#6B2A63"],
];
export function tint(id: string): { bg: string; fg: string } {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = TINTS[h % TINTS.length];
  return { bg, fg };
}

/** Безопасный путь возврата после входа: только внутренние адреса. */
export function safeNext(next: string | null | undefined, fallback = "/me"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return fallback;
  return next;
}

/** Агороты → «180 ₪» (копейки — только если есть). */
export function shekels(agorot: number, locale: Locale): string {
  const v = agorot / 100;
  const n = new Intl.NumberFormat(INTL[locale], Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  return `${n} ₪`;
}

export function shortDate(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleDateString(INTL[locale], { day: "numeric", month: "long", timeZone: "Asia/Jerusalem" });
}

/** «ноября 2026» / «נובמבר 2026» — для «с …». */
export function monthYear(iso: string, locale: Locale): string {
  if (locale === "ru") {
    // месяц в родительном падеже даёт только формат с числом — число убираем
    return new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }).replace(/^\d+\s/, "").replace(/\s?г\.$/, "");
  }
  return new Date(iso).toLocaleDateString(INTL[locale], { month: "long", year: "numeric" });
}

/** POST/PATCH JSON на свой сервер. Возвращает { ok, error }. */
export async function apiCall(url: string, body: unknown, method = "POST"): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
  try {
    const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, error: data.error, data };
  } catch {
    return { ok: false, error: "network" };
  }
}

/** 42 → «0:42» */
export function clock(sec: number | null | undefined): string {
  const s = Math.round(sec ?? 0);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
