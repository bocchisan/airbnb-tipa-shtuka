export type PublicReview = {
  id: string; invoice_id: string; author_id: string; subject_id: string; rating: number;
  body: string | null; reply: string | null; visible_at: string; about_helper: boolean;
  author_name: string | null; author_deleted: boolean; author_city: string | null; author_city_he: string | null;
  subject_name: string | null; nth_payment: number | null;
};
export const REVIEW_COLS =
  "id,invoice_id,author_id,subject_id,rating,body,reply,visible_at,about_helper,author_name,author_deleted,author_city,author_city_he,subject_name,nth_payment";
