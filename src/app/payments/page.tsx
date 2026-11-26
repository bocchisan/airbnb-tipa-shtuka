"use client";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { Receipt } from "@/components/Icons";
import { useRequireMe } from "@/components/useMe";

/** «Мои оплаты» клиента. Сами оплаты появятся на шаге 4. */
export default function PaymentsPage() {
  const { me } = useRequireMe();
  if (!me) return <main className="screen" />;
  return (
    <main className="screen">
      <div style={{ padding: "20px 20px 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 className="title">Мои оплаты</h1>
        <Link href="/settings" aria-label="Настройки" style={{ textDecoration: "none" }}>
          <Avatar id={me.id} name={me.name || "Я"} path={me.photo_path} size={44} />
        </Link>
      </div>
      <div className="empty">
        <div className="badge"><Receipt size={32} /></div>
        <div className="head">Оплат пока нет</div>
        <div className="text">Когда оплатите счёт помощника, он появится здесь вместе с квитанцией.</div>
      </div>
      <div style={{ padding: "12px 20px 24px" }}>
        <Link href="/" className="btn outline" style={{ height: 54 }}>Найти помощника</Link>
      </div>
    </main>
  );
}
