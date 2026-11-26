import type { Category, Service, Unit } from "./types";

export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME || "[НАЗВАНИЕ]";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "";

export const CATEGORIES: [Category, string][] = [
  ["clean", "Уборка"],
  ["cook", "Готовка"],
  ["shop", "Покупки"],
  ["escort", "Сопровождение"],
  ["fix", "Мелкий ремонт"],
];

export const UNITS: [Unit, string][] = [
  ["hour", "За час"],
  ["once", "За раз"],
  ["deal", "Договоримся"],
];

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

/** Русское склонение: plural(3, ["оплата", "оплаты", "оплат"]) → «оплаты» */
export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

export function rating(r: number | null | undefined): string {
  return r == null ? "" : Number(r).toFixed(1).replace(".", ",");
}

export function servicePrice(s: Pick<Service, "unit" | "price" | "price_from">): string {
  if (s.unit === "deal" || s.price == null) return "договоримся";
  const p = `${s.price_from ? "от " : ""}${s.price} ₪`;
  return s.unit === "hour" ? `${p} за час` : p;
}

/** Самая низкая цена среди услуг, для строки поиска. */
export function minPrice(services: Service[]): number | null {
  const prices = services.filter((s) => s.unit !== "deal" && s.price != null).map((s) => s.price!);
  return prices.length ? Math.min(...prices) : null;
}

export function statLine(paid: number, r: number | null): string {
  if (!paid) return "Новый помощник";
  const base = `${paid} ${plural(paid, ["оплата", "оплаты", "оплат"])}`;
  return r != null ? `${base} · ★ ${rating(r)}` : base;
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

/** Агороты → «180 ₪» (копейки показываем, только если есть). */
export function shekels(agorot: number): string {
  const v = agorot / 100;
  return `${Number.isInteger(v) ? v.toLocaleString("ru-RU") : v.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₪`;
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Jerusalem" });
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

export const RULES_TEXT = "Это нарушает правила: мат, угрозы или оскорбления. Перепишите, пожалуйста";

/** 42 → «0:42» */
export function clock(sec: number | null | undefined): string {
  const s = Math.round(sec ?? 0);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
