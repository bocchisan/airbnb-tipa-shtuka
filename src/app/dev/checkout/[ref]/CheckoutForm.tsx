"use client";
import { useState } from "react";
import { TEST_CARD_DECLINE, TEST_CARD_OK } from "@/lib/payments/test-cards";

export function CheckoutForm({ refId, amount, title, helper, paid, back }: {
  refId: string; amount: number; title: string; helper: string; paid: boolean; back: string;
}) {
  const [card, setCard] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sum = `${amount / 100} ₪`;
  const go = () => {
    const url = new URL(back, location.origin);
    location.href = url.pathname + url.search;
  };
  const pay = async () => {
    setBusy(true);
    setErr(null);
    const res = await fetch(`/api/dev/checkout/${refId}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ card }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (data.error === "unknown_test_card") return setErr("Это не тестовая карта. Используйте одну из карт ниже");
    if (data.status === "failed") return setErr("Карта отклонена банком. Попробуйте другую карту");
    if (!res.ok) return setErr("Что-то пошло не так. Попробуйте ещё раз");
    go();
  };
  return (
    <main className="screen">
      <form className="body" style={{ gap: 16, paddingTop: 24 }} onSubmit={(e) => { e.preventDefault(); if (!busy) pay(); }}>
        <div className="muted" style={{ fontSize: 15 }}>{helper} · {title}</div>
        <h1 className="title">Оплата картой</h1>
        {paid ? (
          <>
            <div style={{ fontSize: 17 }}>Этот счёт уже оплачен.</div>
            <button type="button" className="btn" onClick={go}>Вернуться</button>
          </>
        ) : (
          <>
            <input className="input big" inputMode="numeric" autoComplete="cc-number" placeholder="Номер карты" aria-label="Номер карты"
              value={card} onChange={(e) => setCard(e.target.value)} autoFocus />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <input className="input" inputMode="numeric" placeholder="ММ / ГГ" aria-label="Срок действия" defaultValue="12/30" />
              <input className="input" inputMode="numeric" placeholder="CVV" aria-label="CVV" defaultValue="123" />
            </div>
            <div className="small muted" style={{ lineHeight: 1.6 }}>
              Тестовые карты:<br />
              <button type="button" className="link-btn" style={{ height: "auto", color: "var(--green)" }} onClick={() => setCard(TEST_CARD_OK)}>{TEST_CARD_OK}</button> — пройдёт<br />
              <button type="button" className="link-btn" style={{ height: "auto", color: "var(--green)" }} onClick={() => setCard(TEST_CARD_DECLINE)}>{TEST_CARD_DECLINE}</button> — банк отклонит
            </div>
            {err && <div className="error" role="alert">{err}</div>}
            <div className="grow" />
            <button className="btn" disabled={busy || !card}>Оплатить {sum}</button>
            <button type="button" className="link-btn" style={{ alignSelf: "center" }} onClick={go}>Отмена</button>
          </>
        )}
      </form>
    </main>
  );
}
