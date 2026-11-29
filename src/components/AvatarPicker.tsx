"use client";
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useT } from "@/i18n/client";

/** Кнопки «Сделать фото» / «Выбрать из галереи»: прячут input type=file. */
export function PhotoInputs({ onFile, children }: { onFile: (f: File) => void; children: (open: (camera: boolean) => void) => React.ReactNode }) {
  const id = useId();
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) onFile(f);
  };
  const open = useCallback((camera: boolean) => document.getElementById(id + (camera ? "cam" : "gal"))?.click(), [id]);
  return (
    <>
      <input id={id + "cam"} type="file" accept="image/*" capture="user" hidden onChange={pick} />
      <input id={id + "gal"} type="file" accept="image/*" hidden onChange={pick} />
      {children(open)}
    </>
  );
}

const OUT = 512;

/** Экран обрезки: круг, двигать и увеличивать. onDone получает JPEG 512×512. */
export function Cropper({ file, onCancel, onOther, onDone }: {
  file: File; onCancel: () => void; onOther: () => void; onDone: (b: Blob) => Promise<void> | void;
}) {
  const t = useT("components");
  const c = useT("common");
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [src, setSrc] = useState<string>("");
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const [D, setD] = useState(320);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  useEffect(() => {
    setD(Math.min(320, window.innerWidth - 70));
    const url = URL.createObjectURL(file);
    setSrc(url);
    const im = new Image();
    im.onload = () => setImg(im);
    im.onerror = () => setErr(true);
    im.src = url;
    setZoom(1);
    setPos({ x: 0, y: 0 });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const base = img ? D / Math.min(img.naturalWidth, img.naturalHeight) : 1;
  const scale = base * zoom;
  const clamp = (p: { x: number; y: number }, s = scale) => {
    if (!img) return p;
    const mx = (img.naturalWidth * s - D) / 2;
    const my = (img.naturalHeight * s - D) / 2;
    return { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) };
  };
  const setZoomClamped = (z: number) => {
    const nz = Math.max(1, Math.min(4, z));
    setZoom(nz);
    setPos((p) => clamp(p, base * nz));
  };

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      setZoomClamped(pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist));
    } else if (pointers.current.size === 1) {
      setPos((p) => clamp({ x: p.x + e.clientX - prev.x, y: p.y + e.clientY - prev.y }));
    }
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  const done = async () => {
    if (!img) return;
    setBusy(true);
    const c = document.createElement("canvas");
    c.width = OUT;
    c.height = OUT;
    const sw = D / scale;
    const sx = img.naturalWidth / 2 - pos.x / scale - sw / 2;
    const sy = img.naturalHeight / 2 - pos.y / scale - sw / 2;
    c.getContext("2d")!.drawImage(img, sx, sy, sw, sw, 0, 0, OUT, OUT);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.88));
    try {
      if (blob) await onDone(blob);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 80, background: "#161616", color: "#fff", display: "flex", flexDirection: "column" }}>
      <div style={{ maxWidth: "var(--page)", width: "100%", margin: "0 auto", flexGrow: 1, display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "12px 20px 0", display: "flex", justifyContent: "space-between", alignItems: "center", height: 56 }}>
          <button onClick={onCancel} style={{ border: 0, background: "transparent", color: "#7fd1bd", fontSize: 16, fontWeight: 500, height: 44 }}>{c.cancel}</button>
          <button onClick={onOther} style={{ border: 0, background: "transparent", color: "#7fd1bd", fontSize: 16, fontWeight: 500, height: 44 }}>{t.cropOther}</button>
        </div>
        <div
          style={{ flexGrow: 1, position: "relative", overflow: "hidden", touchAction: "none", display: "flex", alignItems: "center", justifyContent: "center" }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          onWheel={(e) => setZoomClamped(zoom * (e.deltaY < 0 ? 1.08 : 0.93))}
        >
          {err && <div className="small" style={{ color: "#c4c4c4" }}>{t.badPhoto}</div>}
          {img && (
            <img src={src} alt={t.chosenPhoto} draggable={false}
              style={{ position: "absolute", left: "50%", top: "50%", width: img.naturalWidth * scale, height: img.naturalHeight * scale, maxWidth: "none",
                transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`, userSelect: "none", pointerEvents: "none" }} />
          )}
          <div aria-hidden="true" style={{ position: "relative", width: D, height: D, borderRadius: "50%", border: "2px solid #fff", boxShadow: "0 0 0 2000px rgba(0,0,0,0.62)", pointerEvents: "none" }} />
        </div>
        <div style={{ padding: "16px 20px 24px", display: "flex", flexDirection: "column", gap: 16, alignItems: "center" }}>
          <div style={{ fontSize: 14, color: "#c4c4c4" }}>{t.cropHint}</div>
          <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZoomClamped(Number(e.target.value))} aria-label={t.zoom} style={{ width: "100%", accentColor: "#fff" }} />
          <button className="btn" style={{ background: "#fff", color: "var(--ink)" }} onClick={done} disabled={!img || busy}>{busy ? t.saving : c.done}</button>
        </div>
      </div>
    </div>
  );
}
