import { Receipt } from "@/components/Icons";
import { TabBar } from "@/components/TabBar";

// Счета появятся на шаге 4, вместе с подключением платёжки.
export default function InvoicesPage() {
  return (
    <main className="screen">
      <div style={{ padding: "32px 20px 0" }}><h1 className="title">Счета</h1></div>
      <div className="empty">
        <div className="badge"><Receipt size={32} /></div>
        <div className="head">Счетов пока нет</div>
        <div className="text">Выставлять счета можно будет, когда подключим оплату картой. Пока договаривайтесь с клиентами в WhatsApp.</div>
      </div>
      <TabBar active="/me/invoices" />
    </main>
  );
}
