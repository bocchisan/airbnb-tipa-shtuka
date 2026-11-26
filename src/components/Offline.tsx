"use client";
import { useEffect, useState } from "react";

/** «Нет соединения» + «Повторить». Введённое на странице не теряется: страница не перезагружается. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!offline) return null;
  return (
    <div className="offline" role="alert">
      Нет соединения
      <button onClick={() => setOffline(!navigator.onLine)}>Повторить</button>
    </div>
  );
}

/** Ошибка сети или сервера → человеческий текст. */
export function errorText(e: unknown): string {
  if (typeof navigator !== "undefined" && !navigator.onLine) return "Нет соединения. Попробуйте ещё раз";
  const m = (e as { message?: string })?.message ?? "";
  if (/fetch|network/i.test(m)) return "Нет соединения. Попробуйте ещё раз";
  return "Что-то пошло не так. Попробуйте ещё раз";
}
