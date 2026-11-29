"use client";
import { createContext, useContext } from "react";
import { LOCALE_COOKIE, type Locale } from "./config";
import { dicts, type Namespace } from "./dicts";

const Ctx = createContext<Locale>("he");

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <Ctx.Provider value={locale}>{children}</Ctx.Provider>;
}

export function useLocale(): Locale {
  return useContext(Ctx);
}

/** Тексты экрана на текущем языке. */
export function useT<N extends Namespace>(ns: N): (typeof dicts)[N]["ru"] {
  return dicts[ns][useContext(Ctx)] as (typeof dicts)[N]["ru"];
}

/** Сменить язык: кука на год, язык в профиле (если вошёл), перерисовать страницу. */
export async function switchLocale(locale: Locale, saveToProfile?: () => PromiseLike<unknown>) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
  try {
    await saveToProfile?.();
  } catch {}
  location.reload();
}

/** Язык страницы вне React (для общих функций вроде текста ошибки). */
export function pageLocale(): Locale {
  return typeof document !== "undefined" && document.documentElement.lang === "ru" ? "ru" : "he";
}
