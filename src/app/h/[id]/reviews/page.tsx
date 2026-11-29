"use client";
import { use, useCallback, useEffect, useState } from "react";
import { BackBar } from "@/components/BackBar";
import { ReviewList } from "@/components/ReviewList";
import { useLocale, useT } from "@/i18n/client";
import { rating } from "@/lib/format";
import { REVIEW_COLS, type PublicReview } from "@/lib/reviews";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Все отзывы о помощнике. */
export default function AllReviews({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useT("public");
  const locale = useLocale();
  const [helper, setHelper] = useState<{ name: string; rating_avg: number | null } | null>(null);
  const [list, setList] = useState<PublicReview[] | null>(null);
  const sb = supabaseBrowser();

  const load = useCallback(async () => {
    const [h, r] = await Promise.all([
      sb.from("public_helpers").select("name,rating_avg").eq("id", id).maybeSingle(),
      sb.from("public_reviews").select(REVIEW_COLS).eq("subject_id", id).eq("about_helper", true).order("visible_at", { ascending: false }).limit(200),
    ]);
    setHelper(h.data);
    setList((r.data ?? []) as PublicReview[]);
  }, [id, sb]);

  useEffect(() => { load(); }, [load]);
  if (!list) return <main className="screen" />;
  const n = list.length;

  return (
    <main className="screen">
      <BackBar href={`/h/${id}`} />
      <div className="body" style={{ gap: 8 }}>
        <h1 className="title">{t.reviewsCount(n)}</h1>
        {helper && <div className="muted" style={{ fontSize: 15, marginBottom: 8 }}>{helper.name}{helper.rating_avg != null ? ` · ★ ${rating(helper.rating_avg, locale)}` : ""}</div>}
        <ReviewList reviews={list} mode="about" onChanged={load} />
      </div>
    </main>
  );
}
