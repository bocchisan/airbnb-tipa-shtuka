"use client";
import { BackBar } from "@/components/BackBar";
import { Check } from "@/components/Icons";
import { useRequireMe } from "@/components/useMe";
import { supabaseBrowser } from "@/lib/supabase/client";

// Пока переведён только русский. Иврит — шаг 8 порядка сборки.
const LANGS = [
  ["ru", "Русский", true],
  ["he", "עברית", false],
  ["en", "English", false],
  ["ar", "العربية", false],
] as const;

export default function LanguagePage() {
  const { me, setMe } = useRequireMe();
  if (!me) return <main className="screen" />;
  const pick = async (lang: string) => {
    setMe({ ...me, lang });
    await supabaseBrowser().from("people").update({ lang }).eq("id", me.id);
  };
  return (
    <main className="screen">
      <BackBar href="/settings" />
      <div className="body" style={{ gap: 0 }}>
        <h1 className="title" style={{ marginBottom: 12 }}>Язык</h1>
        {LANGS.map(([k, name, ready]) => (
          <button key={k} className="row-link" disabled={!ready} onClick={() => pick(k)} aria-pressed={me.lang === k} style={{ color: ready ? "var(--ink)" : "var(--faint)" }}>
            <span lang={k}>{name}</span>
            {me.lang === k ? <Check /> : !ready && <span className="small">скоро</span>}
          </button>
        ))}
      </div>
    </main>
  );
}
