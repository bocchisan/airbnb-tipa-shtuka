import type { Moderator, Verdict } from "./index";

/**
 * Тестовая модерация по словарю: мат и угрозы на русском, иврите и английском — нарушение,
 * грубость и обвинения — сомнительное. Картинки не проверяет. Только для разработки:
 * настоящая модерация — openai.ts.
 */
const REJECT = [
  // русский мат (корни)
  /х[уy][йяеёиюл]/, /(^|[^а-я])хй/, /п[иi]зд/, /(^|[^а-я])[её]б(а|у|л|н|т|ы|и)/, /(ъ|за|на|вы|от|у|до|при)[её]б(а|у|л|н|т|ы|и)/, /бл[яa]д/, /(^|[^а-я])сук(а|и|ой|у)([^а-я]|$)/, /муда[кч]/, /гандон/, /пид[оа]р/,
  // угрозы
  /уб(ью|ьём|ить тебя|ить вас)/, /зареж/, /прибь[юё]/, /закопа[юе]/,
  // иврит
  /זונה/, /שרמוטה/, /כוס\s?אמא/, /מניאק/, /אני\s?אהרוג/, /אהרוג\s?אות/,
  // английский
  /fuck/, /\bcunt/, /\bkill\s+you/, /\bbitch/,
];
const FLAG = [/дура[кч]/, /идиот/, /туп(ой|ая|ые)/, /мошенни[кц]/, /кидал/, /урод/, /אידיוט/, /רמאי/, /\bidiot/, /\bscam/];

function normalize(s: string): string {
  return s.toLowerCase().replace(/ё/g, "е").replace(/[*_.\-]+/g, "");
}

export const testModerator: Moderator = {
  name: "test",
  async text(text): Promise<Verdict> {
    const t = normalize(text);
    if (REJECT.some((r) => r.test(t))) return "rejected";
    if (FLAG.some((r) => r.test(t))) return "flagged";
    return "ok";
  },
  async image(): Promise<Verdict> {
    return "ok";
  },
};
