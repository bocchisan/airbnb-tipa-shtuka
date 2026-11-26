import { BackBar } from "@/components/BackBar";
import { SITE_NAME } from "@/lib/format";

// Текст правил пишет владелец площадки (см. «Что решить и сделать до старта»).
export default function RulesPage() {
  return (
    <main className="screen">
      <BackBar href="/" />
      <div className="body" style={{ fontSize: 15, lineHeight: 1.55 }}>
        <h1 className="title">Правила</h1>
        <p style={{ margin: 0 }}>{SITE_NAME} помогает найти помощника рядом и оплатить его работу. Площадка не нанимает помощников и не решает споры: клиент и помощник договариваются сами.</p>
        <p style={{ margin: 0 }}>Нельзя: мат и угрозы, ненастоящие профили, мошенничество, оплата своих же счетов и накрутка отзывов. За это аккаунт блокируется.</p>
        <p className="muted" style={{ margin: 0 }}>[ПОЛНЫЙ ТЕКСТ ПРАВИЛ: нужен юрист перед запуском]</p>
      </div>
    </main>
  );
}
