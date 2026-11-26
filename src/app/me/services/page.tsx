"use client";
import { useEffect, useState } from "react";
import { BackBar } from "@/components/BackBar";
import { Chevron } from "@/components/Icons";
import { errorText } from "@/components/Offline";
import { useRequireMe } from "@/components/useMe";
import { CATEGORIES, servicePrice, UNITS } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Service } from "@/lib/types";

type Draft = Service & { priceText: string };
const toDraft = (s: Service): Draft => ({ ...s, priceText: s.price ? String(s.price) : "" });

export default function ServicesPage() {
  const { me } = useRequireMe();
  const [list, setList] = useState<Service[] | null>(null);
  const [open, setOpen] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sb = supabaseBrowser();

  useEffect(() => {
    if (!me) return;
    sb.from("services").select("id,title,category,unit,price,price_from,position").eq("helper_id", me.id).order("position").order("created_at")
      .then(({ data }) => setList((data ?? []) as Service[]));
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me || !list) return <main className="screen" />;

  const edit = (s: Service | null) => {
    setErr(null);
    if (!s) {
      setOpen("new");
      setDraft({ title: "", category: "clean", unit: "hour", price: null, price_from: false, priceText: "" });
    } else {
      setOpen(s.id!);
      setDraft(toDraft(s));
    }
  };

  const valid = (d: Draft) => d.title.trim() && (d.unit === "deal" || Number(d.priceText) > 0);

  const save = async () => {
    if (!draft || !valid(draft)) return setErr("Заполните название и цену");
    setBusy(true);
    const row = {
      title: draft.title.trim(), category: draft.category, unit: draft.unit,
      price: draft.unit === "deal" ? null : Number(draft.priceText),
      price_from: draft.unit === "deal" ? false : draft.price_from,
    };
    const res = open === "new"
      ? await sb.from("services").insert({ ...row, helper_id: me.id, position: list.length }).select().single()
      : await sb.from("services").update(row).eq("id", draft.id!).select().single();
    setBusy(false);
    if (res.error) return setErr(errorText(res.error));
    const saved = res.data as Service;
    setList(open === "new" ? [...list, saved] : list.map((s) => (s.id === saved.id ? saved : s)));
    setOpen(null);
  };

  const remove = async () => {
    if (open === "new") return setOpen(null);
    if (list.length <= 1) return setErr("Оставьте хотя бы одну услугу, иначе клиенты не поймут, чем вы помогаете");
    setBusy(true);
    const { error } = await sb.from("services").delete().eq("id", open!);
    setBusy(false);
    if (error) return setErr(errorText(error));
    setList(list.filter((s) => s.id !== open));
    setOpen(null);
  };

  const editor = draft && (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: "16px 0 18px", borderTop: "1px solid var(--line)" }}>
      <label className="field">Название
        <input className="input" style={{ borderColor: "var(--ink)" }} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={80} autoFocus />
      </label>
      <div className="field"><span>Категория, для фильтра в поиске</span>
        <div className="chips wrap" role="group" aria-label="Категория">
          {CATEGORIES.map(([k, label]) => (
            <button key={k} className="chip" aria-pressed={draft.category === k} onClick={() => setDraft({ ...draft, category: k })}>{label}</button>
          ))}
          <button className="chip" aria-pressed={draft.category === "other"} onClick={() => setDraft({ ...draft, category: "other" })}>Другое</button>
        </div>
      </div>
      <div className="field"><span>Оплата</span>
        <div role="group" aria-label="Оплата" className="seg">
          {UNITS.map(([k, label]) => (
            <button key={k} className="chip" aria-pressed={draft.unit === k} onClick={() => setDraft({ ...draft, unit: k })}>{label}</button>
          ))}
        </div>
      </div>
      {draft.unit !== "deal" && (
        <div style={{ display: "flex", alignItems: "flex-end", gap: 12 }}>
          <label className="field" style={{ flexGrow: 1 }}>Цена, ₪
            <input className="input" inputMode="numeric" value={draft.priceText} onChange={(e) => setDraft({ ...draft, priceText: e.target.value.replace(/\D/g, "").slice(0, 6) })} />
          </label>
          <label className="check" style={{ height: 52 }}>
            <input type="checkbox" checked={draft.price_from} onChange={(e) => setDraft({ ...draft, price_from: e.target.checked })} />
            Цена «от»
          </label>
        </div>
      )}
      {err && <div className="error" role="alert">{err}</div>}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <button className="link-btn red" style={{ fontWeight: 500 }} onClick={remove} disabled={busy}>{open === "new" ? "Отмена" : "Удалить услугу"}</button>
        <button className="pill" style={{ background: "var(--ink)", color: "#fff" }} onClick={save} disabled={busy}>Готово</button>
      </div>
    </div>
  );

  return (
    <main className="screen">
      <BackBar href="/me/profile" />
      <div style={{ flexGrow: 1, padding: "4px 20px 0", display: "flex", flexDirection: "column" }}>
        <h1 className="title" style={{ marginBottom: 16 }}>Услуги и цены</h1>
        {list.map((s) =>
          open === s.id ? <div key={s.id}>{editor}</div> : (
            <button key={s.id} className="row-link" style={{ minHeight: 60, borderTop: "1px solid var(--line)", borderBottom: 0 }} onClick={() => edit(s)}>
              <span style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontWeight: 600 }}>{s.title}</span>
                <span className="small muted">{servicePrice(s)}</span>
              </span>
              <Chevron />
            </button>
          ),
        )}
        {open === "new" && editor}
        <div style={{ borderTop: "1px solid var(--line)" }} />
      </div>
      {open !== "new" && (
        <div style={{ padding: "12px 20px 24px" }}>
          <button className="btn outline" style={{ height: 54 }} onClick={() => edit(null)}>Добавить услугу</button>
        </div>
      )}
    </main>
  );
}
