import "server-only";
import { cookies, headers } from "next/headers";
import { fromAcceptLanguage, isLocale, type Locale } from "./config";
import { dicts, type Namespace } from "./dicts";

/** Язык запроса: кука lang, иначе язык браузера. */
export async function getLocale(): Promise<Locale> {
  const c = (await cookies()).get("lang")?.value;
  if (isLocale(c)) return c;
  return fromAcceptLanguage((await headers()).get("accept-language"));
}

export async function getT<N extends Namespace>(ns: N) {
  const locale = await getLocale();
  return { t: dicts[ns][locale] as (typeof dicts)[N]["ru"], locale };
}
