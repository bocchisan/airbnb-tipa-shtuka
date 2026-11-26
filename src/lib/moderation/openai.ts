import type { Moderator, Verdict } from "./index";

/**
 * Модерация OpenAI (бесплатная): https://developers.openai.com/api/docs/guides/moderation
 * Проверяет текст и картинки. Видео не проверяет — для видео отправляются кадры (шаг 7).
 * Явное нарушение (высокая уверенность) — rejected, остальное отмеченное — flagged.
 */
const URL_ = "https://api.openai.com/v1/moderations";
const REJECT_SCORE = 0.8;
const FLAG_SCORE = 0.4;

type Result = { flagged: boolean; category_scores: Record<string, number> };

async function call(input: unknown): Promise<Verdict> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY не задан");
  const res = await fetch(URL_, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: "omni-moderation-latest", input }),
  });
  if (!res.ok) throw new Error(`moderation ${res.status}`);
  const data = (await res.json()) as { results: Result[] };
  const max = Math.max(0, ...data.results.flatMap((r) => Object.values(r.category_scores)));
  const flagged = data.results.some((r) => r.flagged);
  if (max >= REJECT_SCORE) return "rejected";
  if (flagged || max >= FLAG_SCORE) return "flagged";
  return "ok";
}

export const openaiModerator: Moderator = {
  name: "openai",
  text: (text) => call(text),
  image: (url) => call([{ type: "image_url", image_url: { url } }]),
};
