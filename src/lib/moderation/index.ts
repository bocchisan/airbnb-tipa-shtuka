import "server-only";
import { openaiModerator } from "./openai";
import { testModerator } from "./test";

/**
 * Модерация. ok — публикуем; flagged — публикуем, но кладём пометку в админку;
 * rejected — не публикуем, человек видит «Это нарушает правила».
 * unchecked — модерация выключена (нет ключа в бою): публикуем без проверки.
 */
export type Verdict = "ok" | "flagged" | "rejected" | "unchecked";

export interface Moderator {
  readonly name: string;
  text(text: string): Promise<Verdict>;
  image(url: string): Promise<Verdict>;
}

const noModeration: Moderator = { name: "none", text: async () => "unchecked", image: async () => "unchecked" };

/** MODERATION_PROVIDER: openai | test | none. По умолчанию openai при наличии ключа, при разработке — тестовая. */
export function moderator(): Moderator {
  const name = process.env.MODERATION_PROVIDER
    ?? (process.env.OPENAI_API_KEY ? "openai" : process.env.NODE_ENV === "production" ? "none" : "test");
  if (name === "openai") return openaiModerator;
  if (name === "test") return testModerator;
  return noModeration;
}

/** Для записи в базу: колонки moderation знают только unchecked / ok / flagged. */
export function stored(v: Verdict): "unchecked" | "ok" | "flagged" {
  return v === "flagged" ? "flagged" : v === "ok" ? "ok" : "unchecked";
}

/** Проверить текст; пустой текст не проверяем. Сбой сервиса модерации не мешает человеку: публикуем с пометкой. */
export async function checkText(text: string | null | undefined): Promise<Verdict> {
  if (!text || !text.trim()) return "ok";
  try {
    return await moderator().text(text);
  } catch (e) {
    console.error("moderation", e);
    return "flagged";
  }
}

export async function checkImage(url: string): Promise<Verdict> {
  try {
    return await moderator().image(url);
  } catch (e) {
    console.error("moderation", e);
    return "flagged";
  }
}
