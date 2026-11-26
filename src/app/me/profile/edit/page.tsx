"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Cropper, PhotoInputs } from "@/components/AvatarPicker";
import { BackBar } from "@/components/BackBar";
import { CityInput } from "@/components/CityInput";
import { errorText } from "@/components/Offline";
import { Sheet } from "@/components/Sheet";
import { useRequireMe } from "@/components/useMe";
import { apiCall, RULES_TEXT } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import { removeAvatar, saveAvatar } from "@/lib/upload";

export default function EditProfile() {
  const router = useRouter();
  const { me, setMe } = useRequireMe();
  const [name, setName] = useState("");
  const [cityId, setCityId] = useState<number | null>(null);
  const [area, setArea] = useState("");
  const [about, setAbout] = useState("");
  const [sheet, setSheet] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!me) return;
    setName(me.name ?? "");
    setCityId(me.city_id);
    setArea(me.area ?? "");
    setAbout(me.about ?? "");
  }, [me?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me) return <main className="screen" />;

  const save = async () => {
    if (!name.trim() || !cityId) return setErr("Имя и город нужны, чтобы клиенты вас нашли");
    setBusy(true);
    const { error } = await supabaseBrowser().from("people")
      .update({ name: name.trim(), city_id: cityId, area: area.trim() || null }).eq("id", me.id);
    if (error) {
      setBusy(false);
      return setErr(errorText(error));
    }
    // «О себе» проходит модерацию на сервере.
    if ((about.trim() || null) !== (me.about ?? null)) {
      const r = await apiCall("/api/profile/about", { about });
      if (!r.ok) {
        setBusy(false);
        return setErr(r.error === "violates_rules" ? RULES_TEXT : "Не получилось сохранить. Попробуйте ещё раз");
      }
    }
    setBusy(false);
    router.push("/me/profile");
  };

  const photoAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try { await fn(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <main className="screen">
      <BackBar href="/me/profile" right={<button onClick={save} disabled={busy} style={{ border: 0, background: "transparent", color: "var(--green)", fontSize: 16, fontWeight: 600, padding: "12px 8px" }}>Сохранить</button>} />
      <div className="body">
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Avatar id={me.id} name={me.name} path={me.photo_path} size={84} />
          <button className="pill" onClick={() => setSheet(true)}>Изменить фото</button>
        </div>
        <label className="field">Имя<input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label>
        <div className="field"><span>Город</span><CityInput cityId={cityId} onPick={(c) => setCityId(c.id)} label="Город" /></div>
        <label className="field">Район, если хотите уточнить<input className="input" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Например, Ариэль и Баркан" maxLength={80} /></label>
        <label className="field">О себе<textarea rows={4} className="input" value={about} onChange={(e) => setAbout(e.target.value)} maxLength={600} /></label>
        {err && <div className="error" role="alert">{err}</div>}
      </div>

      <PhotoInputs onFile={(f) => { setSheet(false); setFile(f); }}>
        {(open) => (
          <>
            <Sheet open={sheet} onClose={() => setSheet(false)} label="Фото профиля">
              <button className="sheet-item" onClick={() => open(true)}>Сделать фото</button>
              <button className="sheet-item" onClick={() => open(false)}>Выбрать из галереи</button>
              {me.photo_path && (
                <button className="sheet-item red" onClick={() => { setSheet(false); photoAction(async () => { await removeAvatar(me.id, me.photo_path); setMe({ ...me, photo_path: null }); }); }}>Удалить фото</button>
              )}
            </Sheet>
            {file && (
              <Cropper file={file} onCancel={() => setFile(null)} onOther={() => open(false)}
                onDone={(blob) => photoAction(async () => {
                  const path = await saveAvatar(me.id, blob, me.photo_path);
                  setMe({ ...me, photo_path: path });
                  setFile(null);
                })} />
            )}
          </>
        )}
      </PhotoInputs>
    </main>
  );
}
