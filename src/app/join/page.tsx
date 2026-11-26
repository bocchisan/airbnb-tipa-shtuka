"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Cropper, PhotoInputs } from "@/components/AvatarPicker";
import { CityInput } from "@/components/CityInput";
import { Back, Camera } from "@/components/Icons";
import { errorText } from "@/components/Offline";
import { PhoneAuth, RulesCheckbox } from "@/components/PhoneAuth";
import { useMe } from "@/components/useMe";
import { CATEGORIES, UNITS } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import { saveAvatar } from "@/lib/upload";
import type { Category, Person, Unit } from "@/lib/types";

// Шаги после входа. Номер шага хранится в people.onboarding_step.
const STEPS = ["photo", "name", "area", "service", "price", "done"] as const;
type Step = "phone" | "code" | "rules" | (typeof STEPS)[number];
const TITLES: Record<Step, string> = {
  phone: "Ваш телефон", code: "Код из SMS", rules: "Прежде чем начать", photo: "Ваше фото", name: "Как вас зовут?",
  area: "Где вы работаете?", service: "Чем помогаете?", price: "Сколько это стоит?", done: "Вы в поиске",
};
const ORDER: Step[] = ["phone", "code", ...STEPS];

type Svc = { id: string | null; title: string; category: Category; unit: Unit; price: string };

export default function JoinPage() {
  const { me, setMe, reload } = useMe();
  const [step, setStep] = useState<Step | null>(null);
  const [adult, setAdult] = useState(false);
  const [name, setName] = useState("");
  const [cityId, setCityId] = useState<number | null>(null);
  const [svc, setSvc] = useState<Svc>({ id: null, title: "", category: "clean", unit: "hour", price: "" });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const resume = async (p: Person) => {
    setName(p.name ?? "");
    setCityId(p.city_id);
    const { data } = await supabaseBrowser().from("services").select("id,title,category,unit,price").eq("helper_id", p.id).order("position").limit(1);
    const s = data?.[0];
    if (s) setSvc({ id: s.id, title: s.title, category: s.category, unit: s.unit, price: s.price ? String(s.price) : "" });
    setStep(!p.is_adult || !p.accepted_rules_at ? "rules" : STEPS[Math.min(p.onboarding_step, STEPS.length - 2)]);
  };

  // Куда вернуть человека: продолжаем с сохранённого шага.
  useEffect(() => {
    if (me === undefined || step) return;
    if (me === null) return setStep("phone");
    if (me.onboarded_at) return void location.replace("/me/profile");
    resume(me);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  const sb = supabaseBrowser();
  const save = async (fields: Partial<Person>) => {
    const { data, error } = await sb.from("people").update(fields).eq("id", me!.id).select().single();
    if (error) throw error;
    setMe(data as Person);
  };

  const goTo = async (s: (typeof STEPS)[number]) => {
    const idx = STEPS.indexOf(s);
    if (me && idx > (me.onboarding_step ?? 0)) await save({ onboarding_step: idx });
    setStep(s);
  };

  // Обёртка: занятость, ошибка, переход.
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const afterAuth = async () => {
    await reload();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    const { data } = await sb.from("people")
      .update({ is_adult: true, accepted_rules_at: new Date().toISOString(), is_helper: true })
      .eq("id", user.id).select().single();
    const p = data as Person;
    setMe(p);
    if (p.onboarded_at) return void location.replace("/me/profile");
    await resume(p);
  };

  const back = () => {
    setErr(null);
    if (!step) return;
    const i = STEPS.indexOf(step as (typeof STEPS)[number]);
    if (i > 0) setStep(STEPS[i - 1]);
    else location.href = "/";
  };

  const next = () => run(async () => {
    if (step === "rules") {
      await save({ is_adult: true, accepted_rules_at: new Date().toISOString(), is_helper: true });
      await goTo(STEPS[Math.min(me!.onboarding_step, 4)]);
    } else if (step === "photo") await goTo("name");
    else if (step === "name") {
      await save({ name: name.trim() });
      await goTo("area");
    } else if (step === "area") {
      await save({ city_id: cityId });
      await goTo("service");
    } else if (step === "service") {
      const row = { title: svc.title.trim(), category: svc.category };
      if (svc.id) {
        const { error } = await sb.from("services").update(row).eq("id", svc.id);
        if (error) throw error;
      } else {
        // Цена ещё не известна: временно «договоримся», на следующем шаге уточним.
        const { data, error } = await sb.from("services").insert({ ...row, helper_id: me!.id, unit: "deal" }).select("id").single();
        if (error) throw error;
        setSvc({ ...svc, id: data.id });
      }
      await goTo("price");
    } else if (step === "price") {
      const price = svc.unit === "deal" ? null : Number(svc.price);
      const { error } = await sb.from("services").update({ unit: svc.unit, price }).eq("id", svc.id!);
      if (error) throw error;
      const fin = await sb.rpc("finish_onboarding");
      if (fin.error) throw fin.error;
      await goTo("done");
    }
  });

  if (!step) return <main className="screen" />;

  const shown = step === "phone" || step === "code" ? step : step;
  const progress = Math.round((Math.max(0, ORDER.indexOf(shown === "rules" ? "code" : shown)) / (ORDER.length - 1)) * 100);
  const priceOk = svc.unit === "deal" || (Number(svc.price) > 0 && Number(svc.price) <= 100000);
  const canNext =
    step === "rules" ? adult :
    step === "name" ? name.trim().length > 0 :
    step === "area" ? cityId != null :
    step === "service" ? svc.title.trim().length > 0 :
    step === "price" ? priceOk : true;

  const header = (
    <div className="topbar" style={{ justifyContent: "flex-start" }}>
      {step === "phone" || step === "code" ? (
        <Link href="/" className="icon-btn" aria-label="Назад"><Back /></Link>
      ) : step !== "done" ? (
        <button className="icon-btn" aria-label="Назад" onClick={back}><Back /></button>
      ) : <span style={{ width: 44 }} />}
      <div aria-hidden="true" style={{ flexGrow: 1, height: 4, borderRadius: 2, background: "var(--line)", marginInlineEnd: 8 }}>
        <div style={{ width: `${progress}%`, height: 4, borderRadius: 2, background: "var(--green)", transition: "width 0.3s ease" }} />
      </div>
    </div>
  );

  if (step === "phone" || step === "code") {
    return (
      <main className="screen">
        {header}
        <PhoneAuth
          onDone={afterAuth}
          onStep={(s) => setStep(s)}
          canSend={adult}
          ctaDone="Продолжить"
          extra={<RulesCheckbox checked={adult} onChange={setAdult} />}
        />
      </main>
    );
  }

  return (
    <main className="screen">
      {header}
      <form className="body" style={{ gap: 20, paddingTop: 12 }} onSubmit={(e) => { e.preventDefault(); if (canNext && !busy) next(); }}>
        <h1 className="title">{TITLES[step]}</h1>

        {step === "rules" && <RulesCheckbox checked={adult} onChange={setAdult} />}

        {step === "photo" && me && (
          <PhotoInputs onFile={setFile}>
            {(open) => (
              <button type="button" onClick={() => open(false)} aria-label={me.photo_path ? "Сменить фото" : "Добавить фото"}
                style={{ width: 180, height: 180, borderRadius: 90, border: me.photo_path ? 0 : "2px dashed #b5b5b5", background: "#fafafa", color: "var(--muted)", fontSize: 15, fontWeight: 500, alignSelf: "center", marginTop: 24, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: 0, overflow: "hidden" }}>
                {me.photo_path ? <Avatar id={me.id} name={me.name} path={me.photo_path} size={180} /> : <><Camera />Добавить фото</>}
              </button>
            )}
          </PhotoInputs>
        )}

        {step === "name" && (
          <input type="text" autoComplete="given-name" aria-label="Имя" className="input big" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus />
        )}

        {step === "area" && <CityInput cityId={cityId} onPick={(c) => setCityId(c.id)} big label="Город или район" autoFocus />}

        {step === "service" && (
          <>
            <input type="text" aria-label="Название услуги" placeholder="Например, уборка квартиры" className="input big" value={svc.title} onChange={(e) => setSvc({ ...svc, title: e.target.value })} maxLength={80} autoFocus />
            <div className="chips wrap" role="group" aria-label="Категория">
              {CATEGORIES.map(([k, label]) => (
                <button type="button" key={k} className="chip" aria-pressed={svc.category === k}
                  onClick={() => setSvc({ ...svc, category: k, title: svc.title || label })}>{label}</button>
              ))}
            </div>
          </>
        )}

        {step === "price" && (
          <>
            {svc.unit !== "deal" && (
              <label style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <input type="text" inputMode="numeric" aria-label="Цена" value={svc.price} autoFocus
                  onChange={(e) => setSvc({ ...svc, price: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                  style={{ width: 140, border: 0, borderBottom: "2px solid var(--ink)", outline: 0, fontSize: 56, fontWeight: 700, letterSpacing: -1.5, color: "var(--ink)", background: "transparent" }} />
                <span style={{ fontSize: 22, fontWeight: 500, color: "var(--muted)" }}>{svc.unit === "hour" ? "₪ за час" : "₪ за раз"}</span>
              </label>
            )}
            <div className="chips wrap" role="group" aria-label="Как считается">
              {UNITS.map(([k, label]) => (
                <button type="button" key={k} className="chip" aria-pressed={svc.unit === k} onClick={() => setSvc({ ...svc, unit: k })}>{label}</button>
              ))}
            </div>
          </>
        )}

        {step === "done" && (
          <div style={{ fontSize: 17, lineHeight: 1.45, color: "#404040" }}>Клиенты уже могут вас найти. Добавьте фото работ и ещё услуги, когда будет время.</div>
        )}

        {err && <div className="error" role="alert">{err}</div>}
        <div className="grow" />

        {step === "done" ? (
          <>
            <Link href={`/h/${me!.id}`} className="btn">Посмотреть мой профиль</Link>
            <Link href="/me/profile" style={{ height: 48, fontSize: 16, fontWeight: 600, color: "var(--ink)", textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "center", marginTop: -12 }}>Готово</Link>
          </>
        ) : (
          <>
            <button className="btn" disabled={!canNext || busy}>{step === "price" ? "Готово" : "Дальше"}</button>
            {step === "photo" && !me?.photo_path && (
              <button type="button" className="link-btn" style={{ alignSelf: "center", marginTop: -12 }} onClick={next}>Позже</button>
            )}
          </>
        )}
      </form>

      {file && me && (
        <PhotoInputs onFile={setFile}>
          {(open) => (
            <Cropper file={file} onCancel={() => setFile(null)} onOther={() => open(false)}
              onDone={(blob) => run(async () => {
                const path = await saveAvatar(me.id, blob, me.photo_path);
                setMe({ ...me, photo_path: path });
                setFile(null);
              })} />
          )}
        </PhotoInputs>
      )}
    </main>
  );
}
