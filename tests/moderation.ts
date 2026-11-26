// Тестовая модерация: какие тексты пропускать, отмечать и отклонять. Запуск: npx tsx tests/moderation.ts
import { testModerator as m } from "../src/lib/moderation/test";
const cases: [string, string][] = [
  ["Ходит к маме каждый вторник. Всегда вовремя.", "ok"],
  ["Сукно на диване почистил отлично", "ok"],
  ["Употребляет правильные средства, ебать как чисто", "rejected"],
  ["сука, опоздал", "rejected"],
  ["Ещё раз придёшь — убью", "rejected"],
  ["х*й знает когда придёт", "rejected"],
  ["Он просто идиот", "flagged"],
  ["Настоящий мошенник", "flagged"],
  ["בן זונה", "rejected"],
  ["what the fuck", "rejected"],
  ["Разъебал всю кухню", "rejected"],
  ["Заебался ждать", "rejected"],
  ["Хорошо убрал, ребята довольны", "ok"],
  ["Доехал быстро, привёз лекарства", "ok"],
  ["Учебник для внука купил", "ok"],
  ["Небо, хлеб, требования, плебей", "ok"],
];
(async () => { let bad = 0; for (const [t, want] of cases) { const got = await m.text(t); if (got !== want) { bad++; console.log("FAIL", JSON.stringify(t), got, "want", want); } } console.log(bad ? `${bad} FAIL` : `все ${cases.length} OK`); process.exit(bad ? 1 : 0); })();
