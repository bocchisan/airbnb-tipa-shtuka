"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { normalizePhone, prettyPhone } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorText } from "./Offline";

const RESEND_SEC = 60;
const MAX_TRIES = 5;

/**
 * Телефон → код из SMS. Вызывает onDone(userId) после успешного входа.
 * extra — что показать под полем телефона (например, галочку «Мне есть 18»), canSend — можно ли отправить.
 */
export function PhoneAuth({ onDone, onStep, extra, canSend = true, titles = ["Ваш телефон", "Код из SMS"], ctaDone = "Войти" }: {
  onDone: (userId: string) => Promise<void> | void;
  onStep?: (step: "phone" | "code") => void;
  extra?: ReactNode;
  canSend?: boolean;
  titles?: [string, string];
  ctaDone?: string;
}) {
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [raw, setRaw] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);
  const [tries, setTries] = useState(0);
  const phone = normalizePhone(raw);

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const go = (s: "phone" | "code") => {
    setStep(s);
    onStep?.(s);
  };

  const send = async () => {
    if (!phone) return setErr("Проверьте номер: нужен израильский мобильный, например 050-123-4567");
    setBusy(true);
    setErr(null);
    const { error } = await supabaseBrowser().auth.signInWithOtp({ phone: "+" + phone });
    setBusy(false);
    if (error) {
      if (error.status === 429) return setErr("Слишком много попыток. Подождите немного и попробуйте снова");
      return setErr(errorText(error));
    }
    setCode("");
    setTries(0);
    setLeft(RESEND_SEC);
    go("code");
  };

  const verify = async () => {
    if (tries >= MAX_TRIES) return;
    setBusy(true);
    setErr(null);
    const sb = supabaseBrowser();
    const { data, error } = await sb.auth.verifyOtp({ phone: "+" + phone, token: code, type: "sms" });
    if (error || !data.user) {
      setBusy(false);
      const n = tries + 1;
      setTries(n);
      if (error && error.status !== 400 && error.status !== 403 && error.status !== 422) return setErr(errorText(error));
      return setErr(n >= MAX_TRIES ? "Слишком много неверных попыток. Запросите новый код" : "Неверный код");
    }
    const { data: person } = await sb.from("people").select("banned").eq("id", data.user.id).maybeSingle();
    if (person?.banned) {
      await sb.auth.signOut();
      setBusy(false);
      return setErr("Этот аккаунт заблокирован");
    }
    sb.rpc("log_event", { p_action: "login" }).then(() => {}, () => {});
    await onDone(data.user.id);
    setBusy(false);
  };

  if (step === "phone") {
    return (
      <form className="body" style={{ gap: 20, paddingTop: 12 }} onSubmit={(e) => { e.preventDefault(); send(); }}>
        <h1 className="title">{titles[0]}</h1>
        <input type="tel" inputMode="tel" autoComplete="tel" placeholder="050-000-0000" aria-label="Телефон" className="input big" value={raw} onChange={(e) => setRaw(e.target.value)} autoFocus />
        <div className="small muted">Пришлём код в SMS</div>
        {extra}
        {err && <div className="error" role="alert">{err}</div>}
        <div className="grow" />
        <button className="btn" disabled={busy || !raw || !canSend}>Получить код</button>
      </form>
    );
  }

  const blocked = tries >= MAX_TRIES;
  return (
    <form className="body" style={{ gap: 20, paddingTop: 12 }} onSubmit={(e) => { e.preventDefault(); verify(); }}>
      <h1 className="title">{titles[1]}</h1>
      <div className="muted" style={{ fontSize: 15, marginTop: -8 }}>
        Отправили на {prettyPhone(phone)}.{" "}
        <button type="button" className="link-btn" style={{ height: "auto", color: "var(--green)" }} onClick={() => go("phone")}>Изменить</button>
      </div>
      <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="Код из SMS" className="input code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus disabled={blocked} />
      {err && <div className="error" role="alert">{err}</div>}
      <button type="button" className="link-btn" disabled={left > 0 || busy} onClick={send} style={{ color: left > 0 ? "var(--muted)" : "var(--green)" }}>
        {left > 0 ? `Отправить ещё раз через ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Отправить ещё раз"}
      </button>
      <div className="grow" />
      <button className="btn" disabled={busy || code.length < 4 || blocked}>{ctaDone}</button>
    </form>
  );
}

export function RulesCheckbox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>Мне есть 18 лет, принимаю <Link href="/rules" target="_blank">правила</Link></span>
    </label>
  );
}
