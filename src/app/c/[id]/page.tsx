"use client";
import { use, useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { BackBar } from "@/components/BackBar";
import { ReviewList } from "@/components/ReviewList";
import { plural, rating } from "@/lib/format";
import { REVIEW_COLS, type PublicReview } from "@/lib/reviews";
import { supabaseBrowser } from "@/lib/supabase/client";

type Client = { id: string; name: string | null; photo_path: string | null; city_ru: string | null; paid_count: number; helpers_count: number; rating_avg: number | null; review_count: number; since: string };

/** Профиль клиента: сколько платил, что писал он и что писали о нём. Накрутка через друзей здесь видна. */
export default function ClientProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [c, setC] = useState<Client | null | undefined>(undefined);
  const [about, setAbout] = useState<PublicReview[]>([]);
  const [by, setBy] = useState<PublicReview[]>([]);
  const sb = supabaseBrowser();

  const load = useCallback(async () => {
    const [p, a, b] = await Promise.all([
      sb.rpc("client_profile", { p_id: id }),
      sb.from("public_reviews").select(REVIEW_COLS).eq("subject_id", id).eq("about_helper", false).order("visible_at", { ascending: false }),
      sb.from("public_reviews").select(REVIEW_COLS).eq("author_id", id).eq("about_helper", true).order("visible_at", { ascending: false }),
    ]);
    setC(((p.data as Client[] | null) ?? [])[0] ?? null);
    setAbout((a.data ?? []) as PublicReview[]);
    setBy((b.data ?? []) as PublicReview[]);
  }, [id, sb]);

  useEffect(() => { load(); }, [load]);
  if (c === undefined) return <main className="screen" />;
  if (c === null) return <main className="screen"><BackBar href="/" /><div className="empty"><div className="head">Профиль не найден</div></div></main>;

  // «с ноября 2026»: месяц в родительном падеже даёт формат с числом, число убираем.
  const since = new Date(c.since).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }).replace(/^\d+\s/, "").replace(/\s?г\.$/, "");
  const stat = (v: string, label: string) => (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, padding: "12px 0", alignItems: "center" }}>
      <div style={{ fontSize: 22, fontWeight: 700 }}>{v}</div>
      <div className="small muted" style={{ textAlign: "center" }}>{label}</div>
    </div>
  );

  return (
    <main className="screen">
      <BackBar href="/" />
      <div className="body" style={{ gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Avatar id={c.id} name={c.name} path={c.photo_path} size={64} />
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>{c.name}</h1>
            <div className="small muted">{c.city_ru ? `${c.city_ru} · ` : ""}телефон подтверждён</div>
          </div>
        </div>
        <div style={{ display: "flex", border: "1px solid var(--line)", borderRadius: 14 }}>
          {stat(String(c.paid_count), plural(c.paid_count, ["оплата", "оплаты", "оплат"]))}
          {stat(String(c.helpers_count), plural(c.helpers_count, ["помощник", "помощника", "помощников"]))}
          {stat(c.rating_avg != null ? rating(c.rating_avg) : "—", `оценка · с ${since}`)}
        </div>
        <h2 style={{ margin: "8px 0 0", fontSize: 18, fontWeight: 700 }}>Помощники о клиенте</h2>
        {about.length ? <ReviewList reviews={about} mode="about" onChanged={load} /> : <div className="small muted">Пока нет отзывов</div>}
        <h2 style={{ margin: "8px 0 0", fontSize: 18, fontWeight: 700 }}>Отзывы клиента</h2>
        {by.length ? <ReviewList reviews={by} mode="by" onChanged={load} /> : <div className="small muted">Пока нет отзывов</div>}
      </div>
    </main>
  );
}
