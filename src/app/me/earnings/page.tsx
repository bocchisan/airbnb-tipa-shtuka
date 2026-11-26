import { Chart } from "@/components/Icons";
import { TabBar } from "@/components/TabBar";

export default function EarningsPage() {
  return (
    <main className="screen">
      <div style={{ padding: "32px 20px 0" }}><h1 className="title">Заработок</h1></div>
      <div className="empty">
        <div className="badge"><Chart size={32} /></div>
        <div className="head">Оплат пока нет</div>
        <div className="text">Здесь будут оплаты от клиентов и выплаты на ваш счёт.</div>
      </div>
      <TabBar active="/me/earnings" />
    </main>
  );
}
