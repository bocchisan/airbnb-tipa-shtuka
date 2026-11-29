export type Category = "clean" | "cook" | "shop" | "escort" | "fix" | "other";
export type Unit = "hour" | "once" | "deal";

export type Service = {
  id?: string;
  title: string;
  category: Category;
  unit: Unit;
  price: number | null;
  price_from: boolean;
  position?: number;
};

export type Person = {
  id: string;
  phone: string | null;
  name: string | null;
  city_id: number | null;
  photo_path: string | null;
  lang: string;
  is_adult: boolean;
  accepted_rules_at: string | null;
  banned: boolean;
  is_helper: boolean;
  area: string | null;
  about: string | null;
  accepting: boolean;
  onboarding_step: number;
  onboarded_at: string | null;
  payout_status: "none" | "pending" | "active";
  is_admin: boolean;
};

export type City = { id: number; name_ru: string; name_he: string };

export type SearchRow = {
  id: string;
  name: string;
  photo_path: string | null;
  city_ru: string;
  city_he: string;
  area: string | null;
  paid_count: number;
  rating_avg: number | null;
  review_count: number;
  same_city: boolean;
  distance_km: number | null;
  services: Service[];
};

export type Work = {
  id: string;
  kind: "photo" | "video";
  storage_path: string | null;
  caption: string | null;
  position: number;
  status: "uploading" | "ready";
  duration_sec?: number | null;
  play_url?: string | null;
  play_kind?: "file" | "iframe" | null;
  poster_url?: string | null;
};
