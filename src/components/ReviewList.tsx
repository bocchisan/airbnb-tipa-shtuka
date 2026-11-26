"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiCall, RULES_TEXT, shortDate } from "@/lib/format";
import type { PublicReview } from "@/lib/reviews";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Check } from "./Icons";
import { errorText } from "./Offline";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";

const REASONS = [["abuse", "Мат или угрозы"], ["fake", "Отзыв ненастоящий"], ["fraud", "Мошенничество"], ["other", "Другое"]] as const;

/**
 * Список отзывов. mode="about" — отзывы о человеке (автор со ссылкой);
 * mode="by" — отзывы, которые человек написал (о ком — со ссылкой).
 */
export function ReviewList({ reviews, mode, onChanged }: { reviews: PublicReview[]; mode: "about" | "by"; onChanged?: () => void }) {
  const toast = useToast();
  const [me, setMe] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [report, setReport] = useState<string | null>(null);
  const [reason, setReason] = useState<(typeof REASONS)[number][0]>("abuse");
  const [busy, setBusy] = useState(false);
  const [replied, setReplied] = useState<Record<string, string>>({});
  const sb = supabaseBrowser();

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setMe(data.session?.user.id ?? null));
  }, [sb]);

  const openReport = (id: string) => {
    if (!me) return location.assign(`/login?next=${encodeURIComponent(location.pathname)}`);
    setReport(id);
  };
  const sendReport = async () => {
    setBusy(true);
    const { error } = await sb.from("reports").insert({ target_review: report, reason });
    setBusy(false);
    if (error) return toast.show(errorText(error));
    setReport(null);
    toast.show("Жалоба отправлена");
  };
  const sendReply = async (id: string) => {
    setBusy(true);
    const r = await apiCall(`/api/reviews/${id}/reply`, { text: replyText });
    setBusy(false);
    if (!r.ok) return toast.show(r.error === "violates_rules" ? RULES_TEXT : "Не получилось ответить. Попробуйте ещё раз");
    setReplied({ ...replied, [id]: replyText.trim() });
    setReplyTo(null);
    setReplyText("");
    onChanged?.();
  };

  const profileHref = (id: string, helper: boolean) => (helper ? `/h/${id}` : `/c/${id}`);

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {reviews.map((r) => {
        // Автор отзыва о помощнике — клиент, и наоборот.
        const authorIsHelper = !r.about_helper;
        const who = mode === "about"
          ? (r.author_deleted ? <span>Пользователь удалён</span> : <Link href={profileHref(r.author_id, authorIsHelper)} style={{ fontWeight: 600, textDecoration: "none" }}>{r.author_name}</Link>)
          : <span><span className="muted">{r.about_helper ? "о помощнике " : "о клиенте "}</span><Link href={profileHref(r.subject_id, r.about_helper)} style={{ fontWeight: 600, textDecoration: "none" }}>{r.subject_name ?? "Пользователь удалён"}</Link></span>;
        const reply = r.reply ?? replied[r.id] ?? null;
        const canReply = me === r.subject_id && !reply;
        return (
          <article key={r.id} style={{ display: "flex", flexDirection: "column", gap: 6, padding: "16px 0", borderTop: "1px solid var(--line)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}>
              <span>{who}<span className="muted">{mode === "about" && r.author_city ? ` · ${r.author_city}` : ""} · {shortDate(r.visible_at)}</span></span>
              <span style={{ fontWeight: 500, whiteSpace: "nowrap" }} aria-label={`Оценка ${r.rating}`}>★ {r.rating}</span>
            </div>
            {r.body && <p style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>{r.body}</p>}
            {r.about_helper && r.nth_payment && r.nth_payment > 1 && <div className="small muted">{r.nth_payment}-я оплата этому помощнику</div>}
            {reply && (
              <div style={{ marginInlineStart: 12, paddingInlineStart: 12, borderInlineStart: "2px solid var(--line)", fontSize: 14, lineHeight: 1.45 }}>
                <b>{r.subject_name}:</b> {reply}
              </div>
            )}
            {replyTo === r.id ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <textarea rows={3} className="input" placeholder="Ваш ответ. Ответить можно один раз" aria-label="Ответ" value={replyText} onChange={(e) => setReplyText(e.target.value)} maxLength={1000} autoFocus />
                <div style={{ display: "flex", gap: 16 }}>
                  <button className="pill" style={{ background: "var(--ink)", color: "#fff", height: 40 }} disabled={busy || !replyText.trim()} onClick={() => sendReply(r.id)}>Ответить</button>
                  <button className="link-btn" onClick={() => setReplyTo(null)}>Отмена</button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 20 }}>
                {canReply && <button className="link-btn ink" style={{ height: 36, fontSize: 14 }} onClick={() => setReplyTo(r.id)}>Ответить</button>}
                {me !== r.author_id && <button className="link-btn" style={{ height: 36, fontSize: 13, textDecoration: "underline" }} onClick={() => openReport(r.id)}>Пожаловаться</button>}
              </div>
            )}
          </article>
        );
      })}
      {toast.node}
      <Sheet open={!!report} onClose={() => setReport(null)} label="Жалоба на отзыв">
        <h2 className="sheet-title">Что не так с отзывом?</h2>
        {REASONS.map(([k, name]) => (
          <button key={k} className="sheet-item" style={{ fontSize: 16, fontWeight: k === reason ? 600 : 400 }} aria-pressed={k === reason} onClick={() => setReason(k)}>
            <span>{name}</span>{k === reason && <Check />}
          </button>
        ))}
        <div className="small muted" style={{ margin: "12px 0" }}>Отзыв останется виден, пока жалобу не рассмотрят</div>
        <button className="btn dark" onClick={sendReport} disabled={busy}>Отправить жалобу</button>
      </Sheet>
    </div>
  );
}
