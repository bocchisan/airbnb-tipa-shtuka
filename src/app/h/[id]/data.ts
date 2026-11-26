import { supabaseServer } from "@/lib/supabase/server";
import type { Service, Work } from "@/lib/types";

export type HelperPublic = {
  id: string; name: string; photo_path: string | null; city_ru: string; area: string | null; about: string | null;
  accepting: boolean; phone: string; paid_count: number; regular_clients: number; rating_avg: number | null; review_count: number;
};

export type ReviewPublic = {
  id: string; rating: number; body: string | null; reply: string | null; published_at: string;
  author: { id: string; name: string | null; deleted: boolean } | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadHelper(id: string) {
  if (!UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data: helper } = await sb
    .from("public_helpers")
    .select("id,name,photo_path,city_ru,area,about,accepting,phone,paid_count,regular_clients,rating_avg,review_count")
    .eq("id", id)
    .maybeSingle();
  if (!helper) return null;
  const [services, works, reviews] = await Promise.all([
    sb.from("services").select("id,title,category,unit,price,price_from,position").eq("helper_id", id).order("position").order("created_at"),
    sb.from("works").select("id,kind,storage_path,caption,position,status").eq("helper_id", id).eq("status", "ready").order("position").order("created_at"),
    sb.from("reviews").select("id,rating,body,reply,published_at,author_id").eq("subject_id", id)
      .not("published_at", "is", null).order("published_at", { ascending: false }).limit(1),
  ]);
  let review: ReviewPublic | null = null;
  const r = reviews.data?.[0];
  if (r) {
    const { data: author } = await sb.from("public_people").select("id,name,deleted").eq("id", r.author_id).maybeSingle();
    review = { ...r, author };
  }
  return {
    helper: helper as HelperPublic,
    services: (services.data ?? []) as Service[],
    works: (works.data ?? []) as Work[],
    review,
  };
}
