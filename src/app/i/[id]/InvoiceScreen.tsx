"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { CityInput } from "@/components/CityInput";
import { Back, Check, Receipt } from "@/components/Icons";
import { errorText } from "@/components/Offline";
import { PhoneAuth } from "@/components/PhoneAuth";
import { shekels, SITE_NAME, statLine } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";

type Inv = {
  id: string; title: string; amount: number; status: "pending" | "paid" | "cancelled" | "expired" | "refunded";
  created_at: string; helper_id: string; helper_name: string; helper_photo: string | null;
  helper_paid_count: number; helper_rating: number | null; is_own: boolean; paid_by_me: boolean;
};
type Step = "view" | "auth" | "profile" | "redirect";

const ERRORS: Record<string, string> = {
  already_paid: "Счёт уже оплачен",
  cancelled: "Счёт отменён",
  expired: "Счёт больше не действует",
  own_invoice: "Нельзя оплатить свой счёт",
  banned: "Этот аккаунт заблокирован",
  payments_not_configured: "Оплата картой пока не подключена",
};

export function InvoiceScreen({ id }: { id: string }) {
  const router = useRouter();
  const justPaid = useSearchParams().get("paid") === "1";
  const [inv, setInv] = useState<Inv | null | undefined>(undefined);
  const [step, setStep] = useState<Step>("view");
  const [err, setErr] = useState<string | null>(null);
  const [waited, setWaited] = useState(0);
  const sb = supabaseBrowser();

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("get_invoice_public", { p_id: id });
    if (error && error.code !== "22P02") return setErr(errorText(error));
    setInv(((data as Inv[] | null) ?? [])[0] ?? null);
  }, [id, sb]);

  useEffect(() => { load(); }, [load]);

  // Оплата подтвердилась — сразу экран отзыва, как в документе.
  useEffect(() => {
    if (justPaid && inv?.paid_by_me) router.replace(`/review/${id}`);
  }, [justPaid, inv, id, router]);

  // Вернулись с формы карты: счёт отмечается оплаченным по сигналу от платёжки, ждём его.
  useEffect(() => {
    if (!justPaid || !inv || inv.status !== "pending" || waited >= 15) return;
    const t = setTimeout(() => { setWaited((w) => w + 1); load(); }, 2000);
    return () => clearTimeout(t);
  }, [justPaid, inv, waited, load]);

  const checkout = async () => {
    setStep("redirect");
    setErr(null);
    const res = await fetch(`/api/invoices/${id}/checkout`, { method: "POST" }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok && data.url) return void (location.href = data.url);
    setStep("view");
    if (data.error === "profile_incomplete") return setStep("profile");
    if (data.error === "not_signed_in") return setStep("auth");
    setErr(ERRORS[data.error] ?? errorText(res ? null : new Error("network")));
    load();
  };

  const startPay = async () => {
    const { data } = await sb.auth.getSession();
    if (!data.session) return setStep("auth");
    checkout();
  };

  if (inv === undefined) return <main className="screen">{err && <div className="empty"><div className="text">{err}</div></div>}</main>;
  if (inv === null) {
    return (
      <main className="screen">
        <div className="empty"><div className="head">Счёт не найден</div><div className="text">Проверьте ссылку или попросите помощника прислать её ещё раз</div></div>
      </main>
    );
  }

  const sum = shekels(inv.amount);
  const toWhom = `${inv.helper_name} · ${sum}`;

  if (step === "auth") {
    return (
      <main className="screen">
        <PayHeader onBack={() => setStep("view")} text={toWhom} />
        <PhoneAuth ctaDone="Продолжить" onDone={async () => { await load(); checkout(); }} />
      </main>
    );
  }
  if (step === "profile") {
    return (
      <main className="screen">
        <PayHeader onBack={() => setStep("view")} text={toWhom} />
        <ProfileStep onDone={checkout} />
      </main>
    );
  }

  // Вернулся после оплаты
  if (justPaid && (inv.paid_by_me || inv.status === "pending")) {
    const ok = inv.paid_by_me;
    return (
      <main className="screen">
        <div className="empty">
          {ok ? (
            <>
              <div className="badge" style={{ width: 84, height: 84, borderRadius: 42, background: "var(--green)", color: "#fff" }}><Check size={40} color="#fff" /></div>
              <div className="head" style={{ fontSize: 26 }}>Оплачено · {sum}</div>
              <div className="text">{inv.helper_name} получит деньги на свой счёт</div>
            </>
          ) : waited < 15 ? (
            <>
              <div className="head">Проверяем оплату…</div>
              <div className="text">Обычно это несколько секунд</div>
            </>
          ) : (
            <>
              <div className="head">Оплата ещё не подтвердилась</div>
              <div className="text">Если деньги списались, счёт обновится сам. Ничего не нажимайте повторно</div>
              <button className="pill" onClick={() => { setWaited(0); load(); }}>Проверить ещё раз</button>
            </>
          )}
        </div>
        {ok && <div style={{ padding: "12px 20px 24px" }}><Link href="/payments" className="btn">Мои оплаты</Link></div>}
      </main>
    );
  }

  const closed =
    inv.status === "paid" || inv.status === "refunded" ? (inv.paid_by_me ? "Вы оплатили этот счёт" : "Счёт уже оплачен") :
    inv.status === "cancelled" ? "Счёт отменён" :
    inv.status === "expired" ? "Счёт больше не действует" : null;

  return (
    <main className="screen">
      <div style={{ padding: "20px 20px 0", fontSize: 20, fontWeight: 700, letterSpacing: -0.3 }}>{SITE_NAME}</div>
      <div style={{ flexGrow: 1, padding: "0 24px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, textAlign: "center" }}>
        <Avatar id={inv.helper_id} name={inv.helper_name} path={inv.helper_photo} size={72} />
        <div className="muted" style={{ fontSize: 15 }}>
          Счёт · <Link href={`/h/${inv.helper_id}`} style={{ fontWeight: 600, textDecoration: "none" }}>{inv.helper_name}</Link>
        </div>
        <div style={{ fontSize: 56, fontWeight: 700, letterSpacing: -1.5 }}>{sum}</div>
        <div style={{ fontSize: 17 }}>{inv.title}</div>
        <div className="small" style={{ fontWeight: 500, color: inv.helper_paid_count ? "var(--ink)" : "var(--green)" }}>{statLine(inv.helper_paid_count, inv.helper_rating)}</div>
        {closed && <div style={{ marginTop: 12, fontSize: 17, fontWeight: 600 }}>{closed}</div>}
        {inv.is_own && !closed && <div className="small muted" style={{ marginTop: 12 }}>Это ваш счёт. Отправьте ссылку клиенту, оплатить его сами вы не можете</div>}
      </div>
      <div style={{ padding: "12px 20px 24px", display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
        {err && <div className="error" role="alert">{err}</div>}
        {!closed && !inv.is_own && (
          <button className="btn" onClick={startPay} disabled={step === "redirect"}>{step === "redirect" ? "Открываем оплату…" : `Оплатить ${sum}`}</button>
        )}
        {inv.paid_by_me && <Link href="/payments" className="btn outline">Мои оплаты</Link>}
        {inv.is_own && <button className="btn outline" onClick={() => router.push("/me/invoices")}>К моим счетам</button>}
        {!closed && !inv.is_own && <div className="small muted" style={{ display: "flex", alignItems: "center", gap: 6 }}><Receipt size={16} />Оплата картой через защищённую платёжку</div>}
      </div>
    </main>
  );
}

function PayHeader({ onBack, text }: { onBack: () => void; text: string }) {
  return (
    <div className="topbar" style={{ justifyContent: "flex-start" }}>
      <button className="icon-btn" aria-label="Назад" onClick={onBack}><Back /></button>
      <div style={{ fontSize: 15, fontWeight: 600 }}>{text}</div>
    </div>
  );
}

/** Имя, город и галочки — только при первой оплате. */
function ProfileStep({ onDone }: { onDone: () => void }) {
  const sb = supabaseBrowser();
  const [name, setName] = useState("");
  const [cityId, setCityId] = useState<number | null>(null);
  const [adult, setAdult] = useState(false);
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const { data } = await sb.from("people").select("name,city_id,is_adult,accepted_rules_at").eq("id", user.id).single();
      if (!data) return;
      // Подставляем сохранённое, только если человек ещё ничего не ввёл сам.
      setName((v) => v || data.name || "");
      setCityId((v) => v ?? data.city_id);
      setAdult((v) => v || data.is_adult);
      setRules((v) => v || !!data.accepted_rules_at);
    });
  }, [sb]);

  const save = async () => {
    setBusy(true);
    setErr(null);
    const { data: { user } } = await sb.auth.getUser();
    const { error } = await sb.from("people").update({
      name: name.trim(), city_id: cityId, is_adult: true, accepted_rules_at: new Date().toISOString(),
    }).eq("id", user!.id);
    setBusy(false);
    if (error) return setErr(errorText(error));
    onDone();
  };

  const ok = name.trim() && cityId && adult && rules;
  return (
    <form className="body" style={{ gap: 16, paddingTop: 12 }} onSubmit={(e) => { e.preventDefault(); if (ok && !busy) save(); }}>
      <h1 className="title">Как вас зовут?</h1>
      <input className="input big" placeholder="Имя" aria-label="Имя" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus />
      <CityInput cityId={cityId} onPick={(c) => setCityId(c.id)} big label="Город" />
      <label className="check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />Мне есть 18 лет</label>
      <label className="check"><input type="checkbox" checked={rules} onChange={(e) => setRules(e.target.checked)} /><span>Принимаю <Link href="/rules" target="_blank">правила</Link></span></label>
      <div className="small muted">Имя, город и ваши отзывы видны всем</div>
      {err && <div className="error" role="alert">{err}</div>}
      <div className="grow" />
      <button className="btn" disabled={!ok || busy}>Продолжить</button>
    </form>
  );
}
