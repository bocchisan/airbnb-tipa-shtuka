"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { safeNext } from "@/lib/format";

/** Вместо страницы платёжки, где помощник вводит банковский счёт и загружает документы. */
function Payouts() {
  const back = useSearchParams().get("return") ?? "/me/invoices";
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async (approve: boolean) => {
    setBusy(true);
    const res = await fetch("/api/dev/payouts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ approve }) });
    if (!res.ok) {
      setBusy(false);
      return setErr("Не получилось. Вы вошли?");
    }
    const url = new URL(back, location.origin);
    location.href = url.origin === location.origin ? url.pathname + url.search : safeNext(null);
  };
  return (
    <main className="screen">
      <div className="body" style={{ paddingTop: 32 }}>
        <h1 className="title">Подключение выплат</h1>
        <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>
          Здесь у настоящей платёжки помощник вводит банковский счёт и загружает удостоверение личности. Пока платёжка проверяет документы, оплаты принимать можно, а выплаты ждут.
        </p>
        {err && <div className="error">{err}</div>}
        <div className="grow" />
        <button className="btn" disabled={busy} onClick={() => go(false)}>Подключить: документы на проверке</button>
        <button className="btn outline" disabled={busy} onClick={() => go(true)}>Подключить и сразу одобрить</button>
      </div>
    </main>
  );
}

export default function Page() {
  return <Suspense><Payouts /></Suspense>;
}
