"use client";
import { useEffect, useMemo, useState } from "react";
import { useLocale, useT } from "@/i18n/client";
import { cityName } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { City } from "@/lib/types";

let cache: City[] | null = null;
export async function loadCities(): Promise<City[]> {
  if (cache) return cache;
  const { data, error } = await supabaseBrowser().from("cities").select("id,name_ru,name_he").order("name_ru");
  if (error) throw error;
  cache = data as City[];
  return cache;
}

export function useCities() {
  const [cities, setCities] = useState<City[]>(cache ?? []);
  useEffect(() => {
    if (!cache) loadCities().then(setCities).catch(() => {});
  }, []);
  return cities;
}

function matches(cities: City[], q: string): City[] {
  const s = q.trim().toLowerCase().replace(/ё/g, "е");
  if (!s) return [];
  const norm = (x: string) => x.toLowerCase().replace(/ё/g, "е");
  return cities
    .filter((c) => norm(c.name_ru).startsWith(s) || c.name_he.startsWith(s) || norm(c.name_ru).includes("-" + s) || c.name_he.includes(" " + s))
    .slice(0, 6);
}

/** Поле города с подсказками под ним. value — выбранный город, text — то, что набрано. */
export function CityInput({ cityId, onPick, className, big, label, autoFocus }: {
  cityId: number | null; onPick: (c: City) => void; className?: string; big?: boolean; label: string; autoFocus?: boolean;
}) {
  const cities = useCities();
  const locale = useLocale();
  const t = useT("components");
  const picked = useMemo(() => cities.find((c) => c.id === cityId) ?? null, [cities, cityId]);
  const [text, setText] = useState<string | null>(null);
  const pickedName = picked ? cityName(picked, locale) : "";
  const shown = text ?? pickedName;
  const list = text != null && text !== pickedName ? matches(cities, text) : [];
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <input
        type="text"
        value={shown}
        placeholder={t.city}
        aria-label={label}
        autoComplete="off"
        autoFocus={autoFocus}
        className={className ?? `input ${big ? "big" : ""}`}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && list[0]) {
            onPick(list[0]);
            setText(null);
          }
        }}
      />
      {list.length > 0 && (
        <div role="listbox" aria-label={t.citiesLabel} style={{ display: "flex", flexDirection: "column" }}>
          {list.map((c) => (
            <button
              key={c.id}
              role="option"
              aria-selected={false}
              className="sheet-item"
              style={{ minHeight: 52 }}
              onClick={() => {
                onPick(c);
                setText(null);
              }}
            >
              {cityName(c, locale)}
            </button>
          ))}
        </div>
      )}
      {text != null && text.trim() !== "" && list.length === 0 && text !== pickedName && cities.length > 0 && (
        <div className="small muted" style={{ paddingTop: 8 }}>{t.noCity}</div>
      )}
    </div>
  );
}
