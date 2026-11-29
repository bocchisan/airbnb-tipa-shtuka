// Языки сайта. Иврит — по умолчанию: площадка израильская.
// Английский и арабский есть в списке (settings/language), но пока не переведены.
export const LOCALES = ["he", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "he";
export const LOCALE_COOKIE = "lang";

export const DIR: Record<Locale, "rtl" | "ltr"> = { he: "rtl", ru: "ltr" };
export const INTL: Record<Locale, string> = { he: "he-IL", ru: "ru-RU" };
export const LOCALE_NAMES: Record<Locale, string> = { he: "עברית", ru: "Русский" };

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

/** Язык из заголовка браузера: he/iw → иврит, ru → русский, иначе по умолчанию. */
export function fromAcceptLanguage(header: string | null): Locale {
  const h = (header ?? "").toLowerCase();
  const first = h.split(",").map((p) => p.trim().slice(0, 2)).find((c) => c === "he" || c === "iw" || c === "ru");
  return first === "ru" ? "ru" : first ? "he" : DEFAULT_LOCALE;
}
