"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { CityInput } from "@/components/CityInput";
import { Check, Search } from "@/components/Icons";
import { errorText } from "@/components/Offline";
import { Sheet } from "@/components/Sheet";
import { switchLocale, useLocale, useT } from "@/i18n/client";
import { CATEGORY_KEYS, cityName, minPrice, SITE_NAME, statLine } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Category, SearchRow } from "@/lib/types";

type Sort = "pays" | "rating" | "price";
const SORTS: Sort[] = ["pays", "rating", "price"];
const CHIPS: (Category | "all")[] = ["all", ...CATEGORY_KEYS];
const LAST_CITY = "last-city";

export function SearchScreen() {
  const router = useRouter();
  const t = useT("public");
  const c = useT("common");
  const locale = useLocale();
  const params = useSearchParams();
  const urlCity = Number(params.get("city")) || null;
  const [cityId, setCityId] = useState<number | null>(urlCity);
  const [rows, setRows] = useState<SearchRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chip, setChip] = useState<Category | "all">("all");
  const [sort, setSort] = useState<Sort>("pays");
  const [sortOpen, setSortOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    supabaseBrowser().auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    if (!urlCity) {
      try {
        const saved = Number(localStorage.getItem(LAST_CITY));
        if (saved) setCityId(saved);
      } catch {}
    }
  }, [urlCity]);

  const load = useCallback(async () => {
    setRows(null);
    setError(null);
    const { data, error } = await supabaseBrowser().rpc("search_helpers", { p_city: cityId });
    if (error) setError(errorText(error));
    else setRows(data as SearchRow[]);
  }, [cityId]);

  useEffect(() => {
    load();
  }, [load]);

  const pickCity = (id: number) => {
    setCityId(id);
    try { localStorage.setItem(LAST_CITY, String(id)); } catch {}
    router.replace(`/?city=${id}`, { scroll: false });
  };

  // Если в городе никого нет — показываем соседние города.
  const { list, nobodyHere } = useMemo(() => {
    if (!rows) return { list: null, nobodyHere: false };
    const byCat = rows.filter((r) => chip === "all" || r.services.some((s) => s.category === chip));
    const here = byCat.filter((r) => r.same_city);
    const nobody = cityId != null && here.length === 0;
    let out = cityId != null && here.length ? here : byCat.slice(0, nobody ? 10 : 60);
    out = [...out];
    if (sort === "pays") out.sort((a, b) => b.paid_count - a.paid_count);
    if (sort === "rating") out.sort((a, b) => (b.rating_avg ?? 0) - (a.rating_avg ?? 0));
    if (sort === "price") out.sort((a, b) => (minPrice(a.services) ?? 1e9) - (minPrice(b.services) ?? 1e9));
    if (nobody) out.sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0));
    return { list: out, nobodyHere: nobody };
  }, [rows, chip, sort, cityId]);

  const n = list?.length ?? 0;

  return (
    <main className="screen">
      <div style={{ padding: "20px 20px 0", display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 44 }}>
          <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: -0.3 }}>{SITE_NAME}</div>
          <span style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <button onClick={() => switchLocale(locale === "he" ? "ru" : "he")} lang={locale === "he" ? "ru" : "he"} style={{ border: 0, background: "transparent", fontSize: 14, color: "var(--muted)", height: 44, padding: 0 }}>{c.langSwitch}</button>
          <Link href={signedIn ? "/me" : "/login"} style={{ fontSize: 15, fontWeight: 500, textDecoration: "none", padding: "12px 0" }}>
            {signedIn ? t.cabinet : t.signIn}
          </Link>
          </span>
        </div>
        <label style={{ display: "flex", alignItems: "flex-start", gap: 12, minHeight: 56, padding: "0 18px", border: "1px solid var(--border)", borderRadius: 28, boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }}>
          <span style={{ height: 54, display: "flex", alignItems: "center" }}><Search /></span>
          <div style={{ flexGrow: 1, minWidth: 0 }}>
            <CityInput
              cityId={cityId}
              onPick={(c) => pickCity(c.id)}
              label={t.cityLabel}
              className="city-search"
            />
          </div>
        </label>
        <div className="chips">
          {CHIPS.map((k) => (
            <button key={k} className="chip" aria-pressed={chip === k} onClick={() => setChip(k)}>{k === "all" ? t.all : c.categoryChip[k]}</button>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, color: "var(--muted)" }}>
          <span>{list ? (nobodyHere ? t.nearby : t.found(n)) : " "}</span>
          <button onClick={() => setSortOpen(true)} style={{ border: 0, background: "transparent", color: "var(--ink)", fontWeight: 500, height: 44, padding: 0, fontSize: 13 }}>
            {t.sorts[sort]} ▾
          </button>
        </div>
      </div>

      <div style={{ flexGrow: 1, padding: "0 20px", display: "flex", flexDirection: "column" }}>
        {error && (
          <div className="empty">
            <div className="text">{error}</div>
            <button className="pill" onClick={load}>{c.retry}</button>
          </div>
        )}
        {!error && !list && <Skeleton />}
        {nobodyHere && (
          <div style={{ padding: "16px 0", borderTop: "1px solid var(--line)" }}>
            <div style={{ fontSize: 17, fontWeight: 600 }}>{t.nobodyHere}</div>
            {n > 0 && <div className="small muted" style={{ marginTop: 4 }}>{t.fromNeighbours}</div>}
          </div>
        )}
        {list && !nobodyHere && n === 0 && (
          <div className="empty"><div className="text">{t.nobody}</div></div>
        )}
        {list?.map((r) => {
          const price = minPrice(r.services);
          return (
            <Link key={r.id} href={`/h/${r.id}`} style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 0", borderTop: "1px solid var(--line)", textDecoration: "none", color: "var(--ink)" }}>
              <Avatar id={r.id} name={r.name} path={r.photo_path} size={60} />
              <div style={{ flexGrow: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                <div style={{ fontSize: 17, fontWeight: 600 }}>{r.name}</div>
                <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {r.services.map((s) => s.title).join(", ")}
                </div>
                <div className="small" style={{ fontWeight: 500, color: r.paid_count ? "var(--ink)" : "var(--green)" }}>
                  {statLine(r.paid_count, r.rating_avg, locale)}
                  {nobodyHere && <span className="muted" style={{ fontWeight: 400 }}> · {cityName(r, locale)}{r.distance_km != null ? `, ${t.km(r.distance_km)}` : ""}</span>}
                </div>
              </div>
              {price != null && (
                <div style={{ fontSize: 15, fontWeight: 600, whiteSpace: "nowrap" }}>
                  <span style={{ fontWeight: 400, color: "var(--muted)" }}>{t.from}</span>{price} ₪
                </div>
              )}
            </Link>
          );
        })}
      </div>

      <div style={{ padding: "12px 20px 24px", borderTop: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 14 }}>
        <span className="muted">{t.lookingForWork}</span>
        <Link href="/join" style={{ fontWeight: 600, textDecoration: "none", padding: "12px 0" }}>{t.becomeHelper}</Link>
      </div>

      <Sheet open={sortOpen} onClose={() => setSortOpen(false)} label={t.sortTitle}>
        <h2 className="sheet-title">{t.sortTitle}</h2>
        {SORTS.map((k) => (
          <button key={k} className="sheet-item" style={{ fontWeight: k === sort ? 600 : 400, fontSize: 16 }} onClick={() => { setSort(k); setSortOpen(false); }}>
            <span>{t.sorts[k]}</span>
            {k === sort && <Check />}
          </button>
        ))}
      </Sheet>
    </main>
  );
}

function Skeleton() {
  const label = useT("common").loading;
  const widths = [[96, 170], [70, 140], [84, 180], [60, 120], [100, 160], [76, 150]];
  return (
    <div role="status" aria-label={label} className="skeleton" style={{ display: "flex", flexDirection: "column" }}>
      {widths.map(([a, b], i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 0", borderTop: "1px solid var(--line)" }}>
          <div className="bone" style={{ width: 60, height: 60, borderRadius: 30, flexShrink: 0 }} />
          <div style={{ flexGrow: 1, display: "flex", flexDirection: "column", gap: 9 }}>
            <div className="bone" style={{ width: a, height: 14 }} />
            <div className="bone" style={{ width: b, height: 11, background: "#f1f1f1" }} />
            <div className="bone" style={{ width: 90, height: 11, background: "#f1f1f1" }} />
          </div>
          <div className="bone" style={{ width: 52, height: 14 }} />
        </div>
      ))}
    </div>
  );
}
