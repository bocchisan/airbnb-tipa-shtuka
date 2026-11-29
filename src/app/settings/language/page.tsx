"use client";
import { BackBar } from "@/components/BackBar";
import { Check } from "@/components/Icons";
import { useRequireMe } from "@/components/useMe";
import { switchLocale, useLocale, useT } from "@/i18n/client";
import { isLocale } from "@/i18n/config";
import { supabaseBrowser } from "@/lib/supabase/client";

// Переведены иврит и русский. Английский и арабский — позже.
const LANGS = [
  ["he", "עברית"],
  ["ru", "Русский"],
  ["en", "English"],
  ["ar", "العربية"],
] as const;

export default function LanguagePage() {
  const { me } = useRequireMe();
  const t = useT("account");
  const locale = useLocale();
  if (!me) return <main className="screen" />;
  const pick = (lang: string) => {
    if (!isLocale(lang) || lang === locale) return;
    switchLocale(lang, () => supabaseBrowser().from("people").update({ lang }).eq("id", me.id).then());
  };
  return (
    <main className="screen">
      <BackBar href="/settings" />
      <div className="body" style={{ gap: 0 }}>
        <h1 className="title" style={{ marginBottom: 12 }}>{t.language}</h1>
        {LANGS.map(([k, name]) => {
          const ready = isLocale(k);
          return (
            <button key={k} className="row-link" disabled={!ready} onClick={() => pick(k)} aria-pressed={locale === k} style={{ color: ready ? "var(--ink)" : "var(--faint)" }}>
              <span lang={k}>{name}</span>
              {locale === k ? <Check /> : !ready && <span className="small">{t.soon}</span>}
            </button>
          );
        })}
      </div>
    </main>
  );
}
