import Link from "next/link";

export default function NotFound() {
  return (
    <main className="screen">
      <div className="empty">
        <div className="head">Страница не найдена</div>
        <div className="text">Возможно, профиль удалён или ссылка неверная</div>
        <Link href="/" className="btn" style={{ marginTop: 12 }}>На главную</Link>
      </div>
    </main>
  );
}
