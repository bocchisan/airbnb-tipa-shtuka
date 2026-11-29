import type { Locale } from "./config";

/**
 * Словарь одного экрана: русский и иврит. Форма иврита обязана совпадать с русской —
 * TypeScript не даст забыть перевод. Значения — строки или функции (для чисел и имён).
 */
export function defineDict<T>(d: { ru: T; he: NoInfer<T> }): Record<Locale, T> {
  return d;
}

/** Русское склонение: ru(3, ["оплата", "оплаты", "оплат"]) → «оплаты». */
export function ruPlural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}
