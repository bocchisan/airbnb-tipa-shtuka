"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BackBar } from "@/components/BackBar";
import { Plus } from "@/components/Icons";
import { errorText } from "@/components/Offline";
import { Sheet } from "@/components/Sheet";
import { useRequireMe } from "@/components/useMe";
import { apiCall, clock, publicUrl, RULES_TEXT } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Work } from "@/lib/types";
import { resizeImage, uploadWithProgress } from "@/lib/upload";
import { probeVideo, uploadVideo } from "@/lib/video-client";

const MAX_WORKS = 20;
const MAX_VIDEO = 60;
const COLS = "id,kind,storage_path,caption,position,status,duration_sec,poster_url,play_url,play_kind";

const VIDEO_ERRORS: Record<string, string> = {
  too_long: "Видео должно быть не длиннее минуты",
  violates_rules: "Это видео нарушает правила и не опубликовано",
  works_limit: `Не больше ${MAX_WORKS} работ в профиле`,
  video_failed: "Не получилось обработать видео. Попробуйте другое",
  still_processing: "Видео ещё обрабатывается. Загляните сюда через пару минут",
  bad_video: "Не получилось открыть это видео",
};
type Tile = Work & { progress?: number; preview?: string };

export default function WorksEdit() {
  const { me } = useRequireMe();
  const [list, setList] = useState<Tile[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cam = useRef<HTMLInputElement>(null);
  const camVideo = useRef<HTMLInputElement>(null);
  const gal = useRef<HTMLInputElement>(null);
  const sb = supabaseBrowser();

  useEffect(() => {
    if (!me) return;
    sb.from("works").select(COLS).eq("helper_id", me.id).order("position").order("created_at")
      .then(({ data }) => {
        const rows = (data ?? []) as Tile[];
        setList(rows);
        setSel(rows[0]?.id ?? null);
      });
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me || !list) return <main className="screen" />;
  const cur = list.find((t) => t.id === sel) ?? null;
  const patch = (id: string, p: Partial<Tile>) => setList((l) => l!.map((t) => (t.id === id ? { ...t, ...p } : t)));

  const add = async (files: FileList | null) => {
    setSheet(false);
    setErr(null);
    if (!files?.length) return;
    const room = MAX_WORKS - list.length;
    if (room <= 0) return setErr(`Не больше ${MAX_WORKS} работ в профиле`);
    let pos = list.reduce((m, t) => Math.max(m, t.position), -1);
    for (const file of Array.from(files).slice(0, room)) {
      if (file.type.startsWith("video/")) {
        await addVideo(file);
        continue;
      }
      if (!file.type.startsWith("image/")) {
        setErr("Можно добавлять только фото и видео");
        continue;
      }
      pos += 1;
      const { data, error } = await sb.from("works").insert({ helper_id: me.id, kind: "photo", position: pos }).select("id,kind,storage_path,caption,position,status").single();
      if (error) {
        setErr(/works_limit/.test(error.message) ? `Не больше ${MAX_WORKS} работ в профиле` : errorText(error));
        break;
      }
      const tile: Tile = { ...(data as Work), progress: 0.04, preview: URL.createObjectURL(file) };
      setList((l) => [...l!, tile]);
      setSel(tile.id);
      try {
        const blob = await resizeImage(file);
        const path = `${me.id}/${tile.id}.jpg`;
        await uploadWithProgress("works", path, blob, (p) => patch(tile.id, { progress: Math.max(0.04, p) }));
        // Сервер проверяет фото и только потом публикует.
        const r = await apiCall(`/api/works/${tile.id}/publish`, {});
        if (!r.ok) throw new Error(r.error ?? "failed");
        patch(tile.id, { storage_path: path, status: "ready", progress: undefined });
      } catch (e) {
        const rejected = (e as Error).message === "violates_rules";
        if (!rejected) await apiCall(`/api/works/${tile.id}`, {}, "DELETE");
        setList((l) => l!.filter((t) => t.id !== tile.id));
        setErr(rejected ? "Это фото нарушает правила и не опубликовано" : errorText(e));
      }
    }
  };

  // Видео: длину проверяем на телефоне до загрузки, потом сервер ещё раз.
  const addVideo = async (file: File) => {
    let probe;
    try {
      probe = await probeVideo(file);
    } catch {
      return setErr(VIDEO_ERRORS.bad_video);
    }
    if (probe.duration > MAX_VIDEO + 0.5) return setErr(VIDEO_ERRORS.too_long);
    const tempId = "tmp-" + Date.now();
    const preview = probe.poster ? URL.createObjectURL(probe.poster) : undefined;
    setList((l) => [...l!, { id: tempId, kind: "video", storage_path: null, caption: null, position: 1e9, status: "uploading", duration_sec: Math.round(probe.duration), progress: 0.04, preview }]);
    setSel(tempId);
    try {
      const res = await uploadVideo(file, (p) => patch(tempId, { progress: Math.max(0.04, p * 0.9) }));
      if (res.error) throw new Error(res.error);
      const { data } = await sb.from("works").select(COLS).eq("id", res.workId).single();
      setList((l) => l!.map((t) => (t.id === tempId ? { ...(data as Work), preview } : t)));
      setSel(res.workId);
    } catch (e) {
      setList((l) => l!.filter((t) => t.id !== tempId));
      const code = (e as Error).message;
      setErr(VIDEO_ERRORS[code] ?? errorText(e));
    }
  };

  const saveCaption = async () => {
    if (!cur) return;
    const r = await apiCall(`/api/works/${cur.id}`, { caption: cur.caption }, "PATCH");
    if (!r.ok) setErr(r.error === "violates_rules" ? RULES_TEXT : "Не получилось сохранить подпись");
    else setErr(null);
  };

  // Обложка — первая работа. Ставим выбранной позицию меньше всех.
  const makeCover = async () => {
    if (!cur || list[0]?.id === cur.id) return;
    const position = Math.min(...list.map((t) => t.position)) - 1;
    const { error } = await sb.from("works").update({ position }).eq("id", cur.id);
    if (error) return setErr(errorText(error));
    setList([{ ...cur, position }, ...list.filter((t) => t.id !== cur.id)]);
  };

  const remove = async () => {
    if (!cur) return;
    const r = await apiCall(`/api/works/${cur.id}`, {}, "DELETE");
    if (!r.ok) return setErr("Не получилось удалить. Попробуйте ещё раз");
    const rest = list.filter((t) => t.id !== cur.id);
    setList(rest);
    setSel(rest[0]?.id ?? null);
  };

  return (
    <main className="screen">
      <BackBar href="/me/profile" />
      <div className="body">
        <h1 className="title">Мои работы</h1>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
          <button onClick={() => setSheet(true)} aria-label="Добавить фото или видео" disabled={list.length >= MAX_WORKS}
            style={{ aspectRatio: "1", borderRadius: 12, border: "2px dashed #b5b5b5", background: "#fafafa", color: "#404040", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Plus />
          </button>
          {list.map((t, i) => {
            const src = t.preview ?? (t.kind === "video" ? t.poster_url : publicUrl("works", t.storage_path));
            return (
              <div key={t.id} style={{ position: "relative", aspectRatio: "1", borderRadius: 12, background: "#2b2b2b", outline: t.id === sel ? "3px solid var(--green)" : "none", outlineOffset: 2 }}>
                {src && <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 12, opacity: t.progress != null ? 0.6 : 1 }} />}
                <button onClick={() => setSel(t.id)} aria-label={t.caption || `Работа ${i + 1}`} aria-pressed={t.id === sel}
                  style={{ position: "absolute", inset: 0, border: 0, borderRadius: 12, background: "transparent" }} />
                {t.kind === "video" && (
                  <span style={{ position: "absolute", insetInlineEnd: 6, top: 6, padding: "2px 6px", borderRadius: 6, background: "rgba(0,0,0,0.6)", color: "#fff", fontSize: 11, fontWeight: 600, pointerEvents: "none" }}>▶ {clock(t.duration_sec)}</span>
                )}
                {i === 0 && t.progress == null && (
                  <span style={{ position: "absolute", insetInlineStart: 6, bottom: 6, padding: "3px 7px", borderRadius: 7, background: "#fff", fontSize: 11, fontWeight: 600, pointerEvents: "none" }}>Обложка</span>
                )}
                {t.progress != null && (
                  <span aria-label="Загрузка" role="progressbar" aria-valuenow={Math.round(t.progress * 100)} style={{ position: "absolute", insetInline: 10, bottom: 10, height: 5, borderRadius: 3, background: "rgba(255,255,255,0.25)" }}>
                    <span style={{ display: "block", height: 5, borderRadius: 3, background: "#fff", width: `${t.progress * 100}%`, transition: "width 0.2s" }} />
                  </span>
                )}
              </div>
            );
          })}
        </div>
        {err && <div className="error" role="alert">{err}</div>}
        {cur && (
          <>
            <label className="field">Подпись
              <input className="input" value={cur.caption ?? ""} placeholder={cur.kind === "video" ? "Что на видео" : "Что на фото"} maxLength={120}
                onChange={(e) => patch(cur.id, { caption: e.target.value })} onBlur={saveCaption} />
            </label>
            <div style={{ display: "flex", gap: 24 }}>
              <button className="link-btn ink" onClick={makeCover} disabled={list[0]?.id === cur.id}>Сделать обложкой</button>
              <button className="link-btn red" onClick={remove}>Удалить</button>
            </div>
          </>
        )}
        {!list.length && <div className="muted" style={{ fontSize: 15, lineHeight: 1.45 }}>Фото работ помогают клиентам решиться. Добавьте кухню после уборки или обед, который приготовили.</div>}
        <div className="grow" />
        <Link href={`/h/${me.id}`} className="btn outline">Посмотреть в профиле</Link>
      </div>

      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <input ref={camVideo} type="file" accept="video/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <input ref={gal} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <Sheet open={sheet} onClose={() => setSheet(false)} label="Новая работа">
        <button className="sheet-item" onClick={() => cam.current?.click()}>Сделать фото</button>
        <button className="sheet-item" onClick={() => camVideo.current?.click()}>Снять видео <span className="small muted">до минуты</span></button>
        <button className="sheet-item" onClick={() => gal.current?.click()}>Выбрать из галереи</button>
      </Sheet>
    </main>
  );
}
