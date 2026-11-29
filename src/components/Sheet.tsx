"use client";
import { useEffect, type ReactNode } from "react";
import { useT } from "@/i18n/client";

/** Шторка снизу, как в макете. Закрывается по фону и по Escape. */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <>
      <div className={`dim ${open ? "open" : ""}`} onClick={onClose} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label={label} className={`sheet ${open ? "open" : ""}`} aria-hidden={!open}>
        <div className="grip" aria-hidden="true" />
        {children}
      </div>
    </>
  );
}

export function Dialog({ title, text, cta, danger, onConfirm, onCancel, busy }: {
  title: string; text: string; cta: string; danger?: boolean; busy?: boolean;
  onConfirm: () => void; onCancel: () => void;
}) {
  const t = useT("common");
  return (
    <div className="dialog-wrap" onClick={onCancel}>
      <div role="alertdialog" aria-label={title} className="dialog" onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <p>{text}</p>
        <button className={`btn slim ${danger ? "danger" : "dark"}`} onClick={onConfirm} disabled={busy}>{cta}</button>
        <button className="btn slim outline" style={{ borderColor: "var(--border)" }} onClick={onCancel}>{t.cancel}</button>
      </div>
    </div>
  );
}
