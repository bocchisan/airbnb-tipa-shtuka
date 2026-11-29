"use client";
import { useEffect, useState } from "react";
import { Chart } from "@/components/Icons";
import { TabBar } from "@/components/TabBar";
import { useToast } from "@/components/Toast";
import { useRequireMe } from "@/components/useMe";
import { useLocale, useT } from "@/i18n/client";
import { INTL } from "@/i18n/config";
import { shekels, shortDate } from "@/lib/format";
import { INVOICE_COLS, namesFor, type InvoiceRow } from "@/lib/invoices";
import { supabaseBrowser } from "@/lib/supabase/client";

const net = (i: InvoiceRow) => i.amount - (i.fee ?? 0);

export default function EarningsPage() {
  const { me } = useRequireMe();
  const toast = useToast();
  const t = useT("money");
  const locale = useLocale();
  const [list, setList] = useState<InvoiceRow[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!me) return;
    supabaseBrowser().from("invoices").select(INVOICE_COLS).eq("helper_id", me.id).eq("status", "paid").order("paid_at", { ascending: false })
      .then(async ({ data }) => {
        const rows = (data ?? []) as InvoiceRow[];
        setNames(await namesFor(rows.map((r) => r.client_id)));
        setList(rows);
      });
  }, [me]);

  if (!me || !list) return <main className="screen" />;

  const now = new Date();
  const month = list.filter((i) => { const d = new Date(i.paid_at!); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(); });
  const monthSum = month.reduce((s, i) => s + net(i), 0);
  const total = list.reduce((s, i) => s + net(i), 0);
  const where = me.payout_status === "active" ? t.onBalance : t.awaitingDocs;

  // Отчёт за год: дата, клиент, за что, сумма, комиссия, получено. CSV открывается в Excel и Google Таблицах.
  const download = () => {
    const year = now.getFullYear();
    const rows = list.filter((i) => new Date(i.paid_at!).getFullYear() === year);
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv = [
      t.csvHead.join(";"),
      ...rows.map((i) => [new Date(i.paid_at!).toLocaleDateString(INTL[locale]), esc(names[i.client_id!] ?? ""), esc(i.title), i.amount / 100, (i.fee ?? 0) / 100, net(i) / 100].join(";")),
    ].join("\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: t.csvName(year) });
    a.click();
    URL.revokeObjectURL(url);
    toast.show(t.reportSaved);
  };

  return (
    <main className="screen">
      <div style={{ padding: "32px 20px 0", display: "flex", flexDirection: "column", gap: 16 }}>
        <h1 className="title">{t.earnings}</h1>
        {list.length > 0 && (
          <div style={{ background: "var(--green-soft)", borderRadius: 16, padding: "18px 20px", display: "flex", flexDirection: "column", gap: 4 }}>
            <div className="small" style={{ color: "var(--green)", fontWeight: 600, textTransform: "capitalize" }}>{now.toLocaleDateString(INTL[locale], { month: "long" })}</div>
            <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: -1 }}>{shekels(monthSum, locale)}</div>
            <div className="small muted">{t.monthLine(t.paymentsCount(month.length), shekels(total, locale))}</div>
          </div>
        )}
        {me.payout_status === "pending" && <div className="small muted">{t.payoutsLater}</div>}
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <div className="badge"><Chart size={32} /></div>
          <div className="head">{t.noPayments}</div>
          <div className="text">{t.noPaymentsHelper}</div>
        </div>
      ) : (
        <div style={{ flexGrow: 1, padding: "8px 20px 24px", display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)", padding: "16px 0 6px" }}>{t.recent}</div>
          {list.slice(0, 30).map((i) => (
            <div key={i.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "14px 0", borderTop: "1px solid var(--line)" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <div style={{ fontSize: 16, fontWeight: 600 }}>{names[i.client_id!] ?? t.client}</div>
                <div className="small muted">{shortDate(i.paid_at!, locale)} · {where}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "flex-end" }}>
                <div style={{ fontSize: 16, fontWeight: 600, whiteSpace: "nowrap" }}>{shekels(net(i), locale)}</div>
                {!!i.fee && <div className="small muted" style={{ whiteSpace: "nowrap" }}>{t.fee(shekels(i.fee, locale))}</div>}
              </div>
            </div>
          ))}
          <button className="btn outline" style={{ marginTop: 16, height: 52 }} onClick={download}>{t.yearReport}</button>
        </div>
      )}
      {toast.node}
      <TabBar active="/me/earnings" />
    </main>
  );
}
