"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Back, Check, Share } from "@/components/Icons";
import { errorText } from "@/components/Offline";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { clock, plural, publicUrl, servicePrice, SITE_NAME, whatsappLink } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Service, Work } from "@/lib/types";
import type { HelperPublic, ReviewPublic } from "./data";

const REASONS = [
  ["abuse", "Мат или угрозы"],
  ["fake", "Профиль ненастоящий"],
  ["fraud", "Мошенничество"],
  ["other", "Другое"],
] as const;

export function ProfileView({ helper, services, works, review, stats }: {
  helper: HelperPublic; services: Service[]; works: Work[]; review: ReviewPublic | null; stats: string;
}) {
  const params = useSearchParams();
  const toast = useToast();
  const [i, setI] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number][0]>("abuse");
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);
  const total = works.length;
  const work = works[i];
  const url = `/h/${helper.id}`;

  // После входа ради жалобы возвращаемся сюда с ?report=1 — сразу открываем шторку.
  useEffect(() => {
    if (params.get("report") === "1") setReportOpen(true);
  }, [params]);

  const openReport = async () => {
    const { data } = await supabaseBrowser().auth.getSession();
    if (!data.session) {
      location.href = `/login?next=${encodeURIComponent(url + "?report=1")}`;
      return;
    }
    setReportOpen(true);
  };

  const sendReport = async () => {
    setSending(true);
    const { error } = await supabaseBrowser().from("reports").insert({ target_person: helper.id, reason, body: details || null });
    setSending(false);
    if (error) return toast.show(errorText(error));
    setReportOpen(false);
    setDetails("");
    toast.show("Жалоба отправлена");
  };

  const share = async () => {
    const link = location.origin + url;
    try {
      if (navigator.share) await navigator.share({ title: helper.name, url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast.show("Ссылка скопирована");
      }
    } catch {}
  };

  const firstLine = `Здравствуйте, ${helper.name}! Увидел(а) ваш профиль на ${SITE_NAME}. `;
  const photo = work?.kind === "video" ? work.poster_url ?? null : work ? publicUrl("works", work.storage_path) : null;

  return (
    <main className="screen">
      <div style={{ position: "relative", height: 280, flexShrink: 0, background: total ? "#2b2b2b" : "var(--green-soft)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        {photo && <img src={photo} alt={work.caption || "Фото работы"} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
        {!total && <div className="small" style={{ color: "var(--green)", fontWeight: 500 }}>Фото работ пока нет</div>}
        {work?.kind === "video" && (
          <Link href={`${url}/video/${work.id}`} aria-label={`Смотреть видео, ${clock(work.duration_sec)}`}
            style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 68, height: 68, borderRadius: 34, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1 }}>
            <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="#1A1A1A"><path d="M8 5v14l11-7z" /></svg>
          </Link>
        )}
        {total > 1 && (
          <>
            <button onClick={() => setI((i + total - 1) % total)} aria-label="Предыдущая работа" style={{ position: "absolute", insetInlineStart: 0, top: 0, width: "36%", height: "100%", border: 0, background: "transparent" }} />
            <button onClick={() => setI((i + 1) % total)} aria-label="Следующая работа" style={{ position: "absolute", insetInlineEnd: 0, top: 0, width: "36%", height: "100%", border: 0, background: "transparent" }} />
          </>
        )}
        <Link href="/" aria-label="Назад" className="icon-btn" style={{ position: "absolute", insetInlineStart: 12, top: 12, background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,0.18)" }}>
          <Back size={20} />
        </Link>
        <button onClick={share} aria-label="Поделиться профилем" className="icon-btn" style={{ position: "absolute", insetInlineEnd: 12, top: 12, background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,0.18)" }}>
          <Share />
        </button>
        {work?.caption && (
          <div style={{ position: "absolute", insetInlineStart: 12, bottom: 12, maxWidth: 250, padding: "6px 10px", borderRadius: 10, background: "rgba(0,0,0,0.62)", color: "#fff", fontSize: 14, fontWeight: 500 }}>{work.caption}</div>
        )}
        {total > 0 && (
          <Link href={`${url}/works`} style={{ position: "absolute", insetInlineEnd: 12, bottom: 12, padding: "6px 10px", borderRadius: 10, background: "rgba(0,0,0,0.62)", color: "#fff", fontSize: 14, fontWeight: 600, textDecoration: "none" }}>
            {i + 1} / {total}
          </Link>
        )}
      </div>

      <div style={{ flexGrow: 1, padding: "16px 20px 0", display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Avatar id={helper.id} name={helper.name} path={helper.photo_path} size={56} />
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: -0.4 }}>{helper.name}</h1>
            <div className="small muted">{helper.area || helper.city_ru} · телефон подтверждён</div>
          </div>
        </div>
        <div style={{ fontSize: 16, fontWeight: 600, color: helper.paid_count ? "var(--ink)" : "var(--green)" }}>{stats}</div>
        {!helper.accepting && <div className="small muted">Сейчас не принимает новые заказы</div>}
        {helper.about && <p style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>{helper.about}</p>}
        {services.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {services.map((s, n) => (
              <div key={s.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0", borderTop: "1px solid var(--line)", borderBottom: n === services.length - 1 ? "1px solid var(--line)" : 0, fontSize: 15 }}>
                <span>{s.title}</span>
                <span style={{ fontWeight: s.unit === "deal" ? 400 : 600, color: s.unit === "deal" ? "var(--muted)" : "var(--ink)", whiteSpace: "nowrap" }}>{servicePrice(s)}</span>
              </div>
            ))}
          </div>
        )}
        {review ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
              <span>
                {review.author_deleted ? <span style={{ fontWeight: 600 }}>Пользователь удалён</span>
                  : <Link href={`/c/${review.author_id}`} style={{ fontWeight: 600, textDecoration: "none" }}>{review.author_name}</Link>}
                {review.nth_payment && review.nth_payment > 1 ? <span className="muted"> · {review.nth_payment}-я оплата этому помощнику</span> : null}
              </span>
              <span style={{ fontWeight: 500 }}>★ {review.rating}</span>
            </div>
            {review.body && <p style={{ margin: 0, fontSize: 15, lineHeight: 1.45 }}>{review.body}</p>}
            <Link href={`${url}/reviews`} style={{ fontSize: 15, fontWeight: 600, textDecoration: "none", padding: "8px 0" }}>
              {helper.review_count > 1 ? `Все ${helper.review_count} ${plural(helper.review_count, ["отзыв", "отзыва", "отзывов"])}` : "Все отзывы"}
            </Link>
          </div>
        ) : (
          <div className="small muted">Отзывов пока нет</div>
        )}
      </div>

      <div style={{ position: "sticky", bottom: 0, background: "#fff", padding: "12px 20px 16px", borderTop: "1px solid var(--line)", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <a href={whatsappLink(helper.phone, firstLine)} target="_blank" rel="noopener noreferrer" className="btn" style={{ height: 54 }}>Написать в WhatsApp</a>
        <button onClick={openReport} style={{ height: 44, border: 0, background: "transparent", fontSize: 13, color: "var(--muted)", textDecoration: "underline" }}>Пожаловаться</button>
      </div>

      {toast.node}

      <Sheet open={reportOpen} onClose={() => setReportOpen(false)} label="Жалоба">
        <h2 className="sheet-title">Что случилось?</h2>
        {REASONS.map(([k, name]) => (
          <button key={k} className="sheet-item" style={{ fontSize: 16, fontWeight: k === reason ? 600 : 400, minHeight: 54 }} onClick={() => setReason(k)} aria-pressed={k === reason}>
            <span>{name}</span>
            {k === reason && <Check />}
          </button>
        ))}
        <textarea rows={3} placeholder="Подробности" aria-label="Подробности" className="input" style={{ margin: "16px 0" }} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} />
        <button className="btn dark" onClick={sendReport} disabled={sending}>Отправить жалобу</button>
      </Sheet>
    </main>
  );
}
