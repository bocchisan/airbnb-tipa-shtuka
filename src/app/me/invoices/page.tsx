"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Check, Receipt } from "@/components/Icons";
import { errorText } from "@/components/Offline";
import { Dialog, Sheet } from "@/components/Sheet";
import { TabBar } from "@/components/TabBar";
import { useToast } from "@/components/Toast";
import { useRequireMe } from "@/components/useMe";
import { shekels, shortDate } from "@/lib/format";
import { effectiveStatus, INVOICE_COLS, myRatings, namesFor, nthByClient, reviewOpen, type InvoiceRow } from "@/lib/invoices";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Service } from "@/lib/types";

const MIN_AMOUNT = 20;

function waText(i: { title: string; amount: number; id: string }) {
  return `${i.title}: ${shekels(i.amount)}. Оплатить картой: ${location.origin}/i/${i.id}`;
}

/** WhatsApp открываем в окне, созданном сразу по нажатию: иначе телефон заблокирует его как всплывающее. */
function openWhatsApp(text: string, win?: Window | null) {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  if (win) win.location.href = url;
  else window.open(url, "_blank", "noopener");
}

function Invoices() {
  const { me } = useRequireMe();
  const params = useSearchParams();
  const toast = useToast();
  const [list, setList] = useState<InvoiceRow[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [services, setServices] = useState<Service[]>([]);
  const [sheet, setSheet] = useState(false);
  const [what, setWhat] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const known = useRef<Set<string> | null>(null);
  const sb = supabaseBrowser();

  const load = useCallback(async () => {
    if (!me) return;
    const { data } = await sb.from("invoices").select(INVOICE_COLS).eq("helper_id", me.id).order("created_at", { ascending: false }).limit(200);
    const rows = (data ?? []) as InvoiceRow[];
    const n = await namesFor(rows.map((r) => r.client_id));
    setNames(n);
    setRatings(await myRatings(me.id));
    setList(rows);
    // Плашка «Нина оплатила 180 ₪», если оплата пришла, пока экран открыт.
    const paidNow = rows.filter((r) => r.status === "paid");
    if (known.current) {
      const fresh = paidNow.find((r) => !known.current!.has(r.id));
      if (fresh) {
        const nth = nthByClient(rows)[fresh.id];
        setBanner(`${n[fresh.client_id!] ?? "Клиент"} оплатил(а) ${shekels(fresh.amount)}|${nth}-я оплата от этого клиента`);
        setTimeout(() => setBanner(null), 6000);
      }
    }
    known.current = new Set(paidNow.map((r) => r.id));
  }, [me, sb]);

  useEffect(() => {
    if (!me) return;
    if (!me.onboarded_at) return void location.replace("/join");
    load();
    sb.from("services").select("title,category,unit,price,price_from").eq("helper_id", me.id).order("position").then(({ data }) => setServices((data ?? []) as Service[]));
    if (params.get("new") === "1" && me.payout_status !== "none") setSheet(true);
    const t = setInterval(() => document.visibilityState === "visible" && load(), 20000);
    return () => clearInterval(t);
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me || !list) return <main className="screen" />;

  const openNew = async () => {
    setErr(null);
    if (me.payout_status === "none") {
      // Первый счёт: сначала подключение выплат на странице платёжки.
      const res = await fetch("/api/payouts/connect", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ next: "/me/invoices?new=1" }) });
      const data = await res.json().catch(() => ({}));
      if (data.url) return void (location.href = data.url);
      return toast.show(data.error === "payments_not_configured" ? "Оплата картой пока не подключена" : "Не получилось. Попробуйте ещё раз");
    }
    setSheet(true);
  };

  const amountNum = Number(amount.replace(",", "."));
  const canSend = what.trim().length > 0 && amountNum >= MIN_AMOUNT && amountNum <= 40000;

  const send = async () => {
    const win = window.open("", "_blank");
    setBusy(true);
    setErr(null);
    const agorot = Math.round(amountNum * 100);
    const { data, error } = await sb.rpc("create_invoice", { p_title: what.trim(), p_amount: agorot });
    setBusy(false);
    if (error) {
      win?.close();
      return setErr(error.message === "amount_too_small" ? `Минимум ${MIN_AMOUNT} ₪` : errorText(error));
    }
    openWhatsApp(waText({ id: data as string, title: what.trim(), amount: agorot }), win);
    setSheet(false);
    setWhat("");
    setAmount("");
    toast.show("Счёт отправлен");
    load();
  };

  const cancel = async () => {
    const { error } = await sb.rpc("cancel_invoice", { p_id: cancelId });
    setCancelId(null);
    if (error) return toast.show(errorText(error));
    load();
  };

  const pending = list.filter((i) => effectiveStatus(i) === "pending");
  const paid = list.filter((i) => i.status === "paid" || i.status === "refunded");
  const closed = list.filter((i) => ["cancelled", "expired"].includes(effectiveStatus(i)));
  const nth = nthByClient(list);
  const [bannerTitle, bannerSub] = (banner ?? "|").split("|");

  return (
    <main className="screen">
      <div style={{ padding: "32px 20px 0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <h1 className="title">Счета</h1>
        {list.length > 0 && <button className="pill solid" onClick={openNew}>Выставить счёт</button>}
      </div>
      {me.payout_status === "pending" && (
        <div className="small" style={{ margin: "12px 20px 0", padding: "10px 14px", borderRadius: 12, background: "#f9eeda", color: "#5c3d00", lineHeight: 1.4 }}>
          Платёжка проверяет ваши документы. Оплаты принимать можно, выплаты начнутся после проверки.
        </div>
      )}

      {list.length === 0 ? (
        <div className="empty">
          <div className="badge"><Receipt size={32} /></div>
          <div className="head">Счетов пока нет</div>
          <div className="text">Выставите счёт клиенту после первой работы</div>
          <button className="btn" style={{ marginTop: 12 }} onClick={openNew}>Выставить счёт</button>
        </div>
      ) : (
        <div style={{ flexGrow: 1, padding: "8px 20px 24px", display: "flex", flexDirection: "column" }}>
          {pending.length > 0 && <Section title="Ждут оплаты" />}
          {pending.map((i) => (
            <Row key={i.id} title={shekels(i.amount)} sub={`${i.title}, ${shortDate(i.created_at)}`}>
              <button className="pill" style={{ height: 40, fontSize: 14 }} onClick={() => openWhatsApp(waText(i))}>Напомнить</button>
              <button className="link-btn" style={{ fontSize: 13 }} onClick={() => setCancelId(i.id)} aria-label={`Отменить счёт ${i.title}`}>Отменить</button>
            </Row>
          ))}
          {paid.length > 0 && <Section title="Оплачены" />}
          {paid.map((i) => {
            const who = names[i.client_id!] ?? "Клиент";
            const n = nth[i.id];
            return (
              <Row key={i.id} title={`${who} · ${shekels(i.amount)}`}
                sub={i.status === "refunded" ? `${i.title} · возврат` : `${i.title}, ${shortDate(i.paid_at!)}${n > 1 ? ` · ${n}-я оплата от этого клиента` : ""}${ratings[i.id] ? ` · ваш отзыв ★ ${ratings[i.id]}` : ""}`}>
                {!ratings[i.id] && reviewOpen(i) && <Link href={`/review/${i.id}`} className="pill" style={{ height: 40, fontSize: 14 }}>Оставить отзыв</Link>}
              </Row>
            );
          })}
          {closed.length > 0 && <Section title="Отменены и просрочены" />}
          {closed.map((i) => (
            <Row key={i.id} title={shekels(i.amount)} sub={`${i.title} · ${effectiveStatus(i) === "cancelled" ? "отменён" : "срок истёк"}`} muted />
          ))}
        </div>
      )}

      {banner && (
        <div role="status" style={{ position: "fixed", top: 12, left: "50%", transform: "translateX(-50%)", width: "calc(min(var(--page), 100vw) - 24px)", zIndex: 60, background: "var(--ink)", color: "#fff", borderRadius: 16, padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, boxShadow: "0 8px 24px rgba(0,0,0,0.2)" }}>
          <span style={{ width: 36, height: 36, borderRadius: 18, background: "var(--green)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Check size={18} color="#fff" /></span>
          <span style={{ display: "flex", flexDirection: "column" }}><b style={{ fontSize: 15 }}>{bannerTitle}</b><span className="small" style={{ color: "#c4c4c4" }}>{bannerSub}</span></span>
        </div>
      )}

      {toast.node}
      <TabBar active="/me/invoices" />

      <Sheet open={sheet} onClose={() => setSheet(false)} label="Новый счёт">
        <h2 className="sheet-title">Новый счёт</h2>
        <form style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 8 }} onSubmit={(e) => { e.preventDefault(); if (canSend && !busy) send(); }}>
          <label className="field">За что
            <input className="input" value={what} onChange={(e) => setWhat(e.target.value)} placeholder={`Например, уборка ${shortDate(new Date().toISOString())}`} maxLength={120} />
          </label>
          {services.length > 0 && (
            <div className="chips wrap">
              {services.map((s) => (
                <button type="button" key={s.title} className="chip" onClick={() => { setWhat(s.title); if (s.unit === "once" && s.price) setAmount(String(s.price)); }}>{s.title}</button>
              ))}
            </div>
          )}
          <label className="field">Сумма
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, "").slice(0, 8))} placeholder="0" style={{ fontSize: 22, fontWeight: 600 }} />
              <span style={{ fontSize: 22, fontWeight: 500, color: "var(--muted)" }}>₪</span>
            </span>
          </label>
          {amount && amountNum < MIN_AMOUNT && <div className="small muted">Минимум {MIN_AMOUNT} ₪</div>}
          {err && <div className="error" role="alert">{err}</div>}
          <button className="btn" disabled={!canSend || busy}>Отправить в WhatsApp</button>
        </form>
      </Sheet>

      {cancelId && (
        <Dialog title="Отменить счёт?" text="Клиент увидит по ссылке «Счёт отменён» и не сможет его оплатить." cta="Отменить счёт" danger onConfirm={cancel} onCancel={() => setCancelId(null)} />
      )}
    </main>
  );
}

function Section({ title }: { title: string }) {
  return <div style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)", padding: "20px 0 6px" }}>{title}</div>;
}

function Row({ title, sub, muted, children }: { title: string; sub: string; muted?: boolean; children?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "14px 0", borderTop: "1px solid var(--line)", opacity: muted ? 0.6 : 1 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 600 }}>{title}</div>
        <div className="small muted">{sub}</div>
      </div>
      {children && <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", flexShrink: 0 }}>{children}</div>}
    </div>
  );
}

export default function InvoicesPage() {
  return <Suspense><Invoices /></Suspense>;
}
