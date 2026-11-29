"use client";
import Link from "next/link";
import { useState } from "react";
import { BackBar } from "@/components/BackBar";
import { Chevron } from "@/components/Icons";
import { errorText } from "@/components/Offline";
import { Dialog } from "@/components/Sheet";
import { useRequireMe } from "@/components/useMe";
import { useLocale, useT } from "@/i18n/client";
import { LOCALE_NAMES } from "@/i18n/config";
import { prettyPhone, whatsappLink } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";

const SUPPORT = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP;

export default function SettingsPage() {
  const { me } = useRequireMe();
  const t = useT("account");
  const c = useT("common");
  const locale = useLocale();
  const [dlg, setDlg] = useState<"logout" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!me) return <main className="screen" />;

  const logout = async () => {
    setBusy(true);
    await supabaseBrowser().auth.signOut();
    location.replace("/");
  };

  const del = async () => {
    setBusy(true);
    const res = await fetch("/api/account/delete", { method: "POST" }).catch((e) => e as Error);
    if (res instanceof Error || !res.ok) {
      setBusy(false);
      setDlg(null);
      return setErr(res instanceof Error ? errorText(res) : t.deleteFailed2);
    }
    await supabaseBrowser().auth.signOut();
    location.replace("/");
  };

  return (
    <main className="screen">
      <BackBar href={me.onboarded_at ? "/me/profile" : "/payments"} />
      <div className="body" style={{ gap: 0 }}>
        <h1 className="title" style={{ marginBottom: 12 }}>{t.settings}</h1>
        <Link href="/settings/language" className="row-link"><span>{t.language}</span><span className="side">{LOCALE_NAMES[locale]}<Chevron /></span></Link>
        <div className="row-link"><span>{t.phone}</span><span className="side" dir="ltr">{prettyPhone(me.phone)}</span></div>
        {me.onboarded_at && (
          <Link href="/me/invoices" className="row-link">
            <span>{t.payouts}</span>
            <span className="side">{t.payoutStatus[me.payout_status]}<Chevron /></span>
          </Link>
        )}
        {me.is_admin && <Link href="/admin" className="row-link"><span>{t.admin}</span><Chevron /></Link>}
        <Link href="/rules" className="row-link"><span>{t.rules}</span><Chevron /></Link>
        <Link href="/privacy" className="row-link"><span>{t.privacy}</span><Chevron /></Link>
        {SUPPORT && (
          <a href={whatsappLink(SUPPORT, t.supportText)} target="_blank" rel="noopener noreferrer" className="row-link"><span>{t.support}</span><Chevron /></a>
        )}
        <button className="row-link" style={{ fontSize: 16 }} onClick={() => setDlg("logout")}>{t.logout}</button>
        <button className="row-link" style={{ fontSize: 16, color: "var(--danger)", borderBottom: 0 }} onClick={() => setDlg("delete")}>{t.deleteAccount}</button>
        {err && <div className="error" role="alert" style={{ marginTop: 12 }}>{err}</div>}
      </div>
      {dlg === "logout" && (
        <Dialog title={t.logoutTitle} text={t.logoutText} cta={t.logout} onConfirm={logout} onCancel={() => setDlg(null)} busy={busy} />
      )}
      {dlg === "delete" && (
        <Dialog title={t.deleteTitle} danger busy={busy} cta={c.remove} onConfirm={del} onCancel={() => setDlg(null)}
          text={t.deleteText} />
      )}
    </main>
  );
}
