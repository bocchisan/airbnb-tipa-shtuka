import { supabaseServer } from "@/lib/supabase/server";
import { REVIEW_COLS, type PublicReview } from "@/lib/reviews";
import type { Service, Work } from "@/lib/types";

export type HelperPublic = {
  id: string; name: string; photo_path: string | null; city_ru: string; city_he: string; area: string | null; about: string | null;
  accepting: boolean; phone: string; paid_count: number; regular_clients: number; rating_avg: number | null; review_count: number;
};

export type ReviewPublic = PublicReview;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadHelper(id: string) {
  if (!UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data: helper } = await sb
    .from("public_helpers")
    .select("id,name,photo_path,city_ru,city_he,area,about,accepting,phone,paid_count,regular_clients,rating_avg,review_count")
    .eq("id", id)
    .maybeSingle();
  if (!helper) return null;
  const [services, works, reviews] = await Promise.all([
    sb.from("services").select("id,title,category,unit,price,price_from,position").eq("helper_id", id).order("position").order("created_at"),
    sb.from("works").select("id,kind,storage_path,caption,position,status,duration_sec,poster_url,play_url,play_kind").eq("helper_id", id).eq("status", "ready").order("position").order("created_at"),
    sb.from("public_reviews").select(REVIEW_COLS).eq("subject_id", id).eq("about_helper", true)
      .order("visible_at", { ascending: false }).limit(1),
  ]);
  const review = (reviews.data?.[0] ?? null) as ReviewPublic | null;
  return {
    helper: helper as HelperPublic,
    services: (services.data ?? []) as Service[],
    works: (works.data ?? []) as Work[],
    review,
  };
}
