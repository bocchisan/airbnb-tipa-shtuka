"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { Check } from "@/components/Icons";
import { errorText } from "@/components/Offline";
import { useRequireMe } from "@/components/useMe";
import { apiCall, RULES_TEXT, shekels } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";

type State = {
  role: "client" | "helper"; other_id: string; other_name: string | null; amount: number;
  paid_at: string; deadline: string; my_rating: number | null; can_write: boolean;
};

/** Отзыв после оплаты. Один экран для клиента (о помощнике) и помощника (о клиенте). */
export default function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { me } = useRequireMe();
  const [st, setSt] = useState<State | null | undefined>(undefined);
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<"published" | "hidden" | null>(null);

  useEffect(() => {
    if (!me) return;
    supabaseBrowser().rpc("review_state", { p_invoice: id }).then(({ data }) => setSt(((data as State[] | null) ?? [])[0] ?? null));
  }, [me, id]);

  if (!me || st === undefined) return <main className="screen" />;
  const home = st?.role === "helper" ? "/me/invoices" : "/payments";
  if (st === null) {
    return <main className="screen"><div className="empty"><div className="head">Отзыв здесь оставить нельзя</div><Link href="/" className="pill">На главную</Link></div></main>;
  }
  const name = st.other_name ?? "Пользователь удалён";

  const send = async () => {
    setBusy(true);
    setErr(null);
    const r = await apiCall("/api/reviews", { invoiceId: id, rating, body });
    setBusy(false);
    if (!r.ok) {
      const m = r.error;
      return setErr(m === "violates_rules" ? RULES_TEXT : m === "too_late" ? "Срок для отзыва прошёл" : m === "already_written" ? "Вы уже оставили отзыв" : errorText(new Error(m === "network" ? "network" : "x")));
    }
    setSent(r.data!.result as "published" | "hidden");
  };

  if (sent || !st.can_write) {
    const title = sent ? "Спасибо за отзыв" : st.my_rating ? `Ваш отзыв: ★ ${st.my_rating}` : "Срок для отзыва прошёл";
    const text = sent === "published" ? "Отзывы обоих опубликованы"
      : sent === "hidden" ? `Он опубликуется, когда ${name} оставит свой, или через 14 дней`
      : st.my_rating ? "Исправить отправленный отзыв нельзя" : "Отзыв можно оставить в течение 14 дней после оплаты";
    return (
      <main className="screen">
        <div className="empty">
          {sent && <div className="badge" style={{ width: 84, height: 84, borderRadius: 42, background: "var(--green)" }}><Check size={40} color="#fff" /></div>}
          <div className="head" style={{ fontSize: 26 }}>{title}</div>
          <div className="text">{text}</div>
        </div>
        <div style={{ padding: "12px 20px 24px" }}><Link href={home} className="btn">Готово</Link></div>
      </main>
    );
  }

  return (
    <main className="screen">
      <form className="body" style={{ paddingTop: 56, gap: 28 }} onSubmit={(e) => { e.preventDefault(); if (!busy) send(); }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15, fontWeight: 600, color: "var(--green)" }}>
          <span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: 14, background: "var(--green-soft)", display: "flex", alignItems: "center", justifyContent: "center" }}><Check size={16} /></span>
          {st.role === "client" ? `Оплачено · ${shekels(st.amount)}` : `${name} · оплачено ${shekels(st.amount)}`}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h1 className="title">Как всё прошло?</h1>
          <div className="muted" style={{ fontSize: 17 }}>{st.role === "client" ? "Помощник" : "Клиент"}: {name}</div>
        </div>
        <div role="radiogroup" aria-label="Оценка" style={{ display: "flex", gap: 6 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} role="radio" aria-checked={n === rating} aria-label={`Оценка ${n}`} onClick={() => setRating(n)}
              style={{ width: 56, height: 56, border: 0, background: "transparent", padding: 0, fontSize: 44, lineHeight: 1, color: n <= rating ? "var(--ink)" : "#d9d9d9" }}>★</button>
          ))}
        </div>
        <label className="field" style={{ fontSize: 14, color: "var(--ink)" }}>Отзыв
          <textarea rows={5} className="input" placeholder="Расскажите, как всё прошло" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} />
        </label>
        <div className="small muted" style={{ marginTop: -16 }}>{name} не увидит ваш отзыв, пока не напишет свой. Исправить его потом будет нельзя</div>
        {err && <div className="error" role="alert">{err}</div>}
        <div className="grow" />
        <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "center" }}>
          <button className="btn" disabled={busy}>Отправить</button>
          <Link href={home} className="muted" style={{ fontSize: 15, padding: 14 }}>Позже</Link>
        </div>
      </form>
    </main>
  );
}
