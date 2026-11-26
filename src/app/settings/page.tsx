"use client";
import Link from "next/link";
import { useState } from "react";
import { BackBar } from "@/components/BackBar";
import { Chevron } from "@/components/Icons";
import { errorText } from "@/components/Offline";
import { Dialog } from "@/components/Sheet";
import { useRequireMe } from "@/components/useMe";
import { prettyPhone, whatsappLink } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";

const LANGS: Record<string, string> = { ru: "Русский", he: "עברית", en: "English", ar: "العربية" };
const SUPPORT = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP;

export default function SettingsPage() {
  const { me } = useRequireMe();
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
      return setErr(res instanceof Error ? errorText(res) : "Не получилось удалить аккаунт. Напишите в поддержку");
    }
    await supabaseBrowser().auth.signOut();
    location.replace("/");
  };

  return (
    <main className="screen">
      <BackBar href={me.onboarded_at ? "/me/profile" : "/payments"} />
      <div className="body" style={{ gap: 0 }}>
        <h1 className="title" style={{ marginBottom: 12 }}>Настройки</h1>
        <Link href="/settings/language" className="row-link"><span>Язык</span><span className="side">{LANGS[me.lang]}<Chevron /></span></Link>
        <div className="row-link"><span>Телефон</span><span className="side">{prettyPhone(me.phone)}</span></div>
        {me.onboarded_at && (
          <Link href="/me/invoices" className="row-link">
            <span>Выплаты</span>
            <span className="side">{me.payout_status === "active" ? "Подключены" : me.payout_status === "pending" ? "На проверке" : "Не подключены"}<Chevron /></span>
          </Link>
        )}
        {me.is_admin && <Link href="/admin" className="row-link"><span>Админка</span><Chevron /></Link>}
        <Link href="/rules" className="row-link"><span>Правила</span><Chevron /></Link>
        <Link href="/privacy" className="row-link"><span>Конфиденциальность</span><Chevron /></Link>
        {SUPPORT && (
          <a href={whatsappLink(SUPPORT, "Здравствуйте! Вопрос по сайту: ")} target="_blank" rel="noopener noreferrer" className="row-link"><span>Поддержка</span><Chevron /></a>
        )}
        <button className="row-link" style={{ fontSize: 16 }} onClick={() => setDlg("logout")}>Выйти</button>
        <button className="row-link" style={{ fontSize: 16, color: "var(--danger)", borderBottom: 0 }} onClick={() => setDlg("delete")}>Удалить аккаунт</button>
        {err && <div className="error" role="alert" style={{ marginTop: 12 }}>{err}</div>}
      </div>
      {dlg === "logout" && (
        <Dialog title="Выйти из аккаунта?" text="Чтобы войти снова, понадобится код из SMS." cta="Выйти" onConfirm={logout} onCancel={() => setDlg(null)} busy={busy} />
      )}
      {dlg === "delete" && (
        <Dialog title="Удалить аккаунт?" danger busy={busy} cta="Удалить" onConfirm={del} onCancel={() => setDlg(null)}
          text="Профиль, фото, услуги и отзывы о вас будут удалены. Ваши отзывы о других останутся с подписью «пользователь удалён». Восстановить аккаунт нельзя." />
      )}
    </main>
  );
}
