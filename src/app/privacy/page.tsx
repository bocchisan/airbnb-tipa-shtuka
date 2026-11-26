import { BackBar } from "@/components/BackBar";

export default function PrivacyPage() {
  return (
    <main className="screen">
      <BackBar href="/" />
      <div className="body" style={{ fontSize: 15, lineHeight: 1.55 }}>
        <h1 className="title">Конфиденциальность</h1>
        <p style={{ margin: 0 }}>Мы храним телефон, имя, город и фото. Телефон помощника виден всем, потому что на него ведёт кнопка WhatsApp. Телефоны клиентов никому не показываются.</p>
        <p style={{ margin: 0 }}>Данные карт хранятся у платёжной системы, не у нас.</p>
        <p className="muted" style={{ margin: 0 }}>[ПОЛНЫЙ ТЕКСТ: нужен юрист перед запуском]</p>
      </div>
    </main>
  );
}
