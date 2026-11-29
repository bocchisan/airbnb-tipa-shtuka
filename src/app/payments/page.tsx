"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Receipt } from "@/components/Icons";
import { useRequireMe } from "@/components/useMe";
import { useLocale, useT } from "@/i18n/client";
import { shekels, shortDate } from "@/lib/format";
import { INVOICE_COLS, myRatings, namesFor, reviewOpen, type InvoiceRow } from "@/lib/invoices";
import { supabaseBrowser } from "@/lib/supabase/client";

/** «Мои оплаты» клиента: все помощники, которым он платил. */
export default function PaymentsPage() {
  const { me } = useRequireMe();
  const t = useT("money");
  const locale = useLocale();
  const [list, setList] = useState<InvoiceRow[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [ratings, setRatings] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!me) return;
    supabaseBrowser().from("invoices").select(INVOICE_COLS).eq("client_id", me.id).in("status", ["paid", "refunded"]).order("paid_at", { ascending: false })
      .then(async ({ data }) => {
        const rows = (data ?? []) as InvoiceRow[];
        setNames(await namesFor(rows.map((r) => r.helper_id)));
        setRatings(await myRatings(me.id));
        setList(rows);
      });
  }, [me]);

  if (!me || !list) return <main className="screen" />;

  const byHelper = new Map<string, InvoiceRow[]>();
  for (const i of list) byHelper.set(i.helper_id, [...(byHelper.get(i.helper_id) ?? []), i]);

  return (
    <main className="screen">
      <div style={{ padding: "20px 20px 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 className="title">{t.myPayments}</h1>
        <Link href="/settings" aria-label={t.settings} style={{ textDecoration: "none" }}>
          <Avatar id={me.id} name={me.name || t.me} path={me.photo_path} size={44} />
        </Link>
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <div className="badge"><Receipt size={32} /></div>
          <div className="head">{t.noPayments}</div>
          <div className="text">{t.noPaymentsClient}</div>
        </div>
      ) : (
        <div style={{ flexGrow: 1, padding: "8px 20px 0", display: "flex", flexDirection: "column" }}>
          {[...byHelper.entries()].map(([helperId, rows]) => (
            <div key={helperId} style={{ display: "flex", flexDirection: "column", paddingTop: 20 }}>
              <Link href={`/h/${helperId}`} style={{ display: "flex", alignItems: "center", gap: 12, paddingBottom: 8, textDecoration: "none", color: "var(--ink)" }}>
                <Avatar id={helperId} name={names[helperId] ?? null} path={null} size={48} />
                <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontSize: 17, fontWeight: 600 }}>{names[helperId] ?? t.helper}</span>
                  <span className="small muted">{t.paymentsCount(rows.length)}</span>
                </span>
              </Link>
              {rows.map((i) => (
                <div key={i.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "14px 0", borderTop: "1px solid var(--line)" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    <div style={{ fontSize: 16, fontWeight: 600 }}>{shekels(i.amount, locale)}{i.status === "refunded" ? ` · ${t.refund}` : ""}</div>
                    <div className="small muted">{i.title}, {shortDate(i.paid_at!, locale)}{ratings[i.id] ? ` · ${t.yourReview(ratings[i.id])}` : ""}</div>
                  </div>
                  {!ratings[i.id] && reviewOpen(i) && (
                    <Link href={`/review/${i.id}`} className="pill" style={{ height: 40, fontSize: 14 }}>{t.leaveReview}</Link>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      <div style={{ padding: "12px 20px 24px" }}>
        <Link href="/" className="btn outline" style={{ height: 54 }}>{t.findHelper}</Link>
      </div>
    </main>
  );
}
