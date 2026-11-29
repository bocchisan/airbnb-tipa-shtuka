"use client";
import { useEffect, useState } from "react";
import { pageLocale, useT } from "@/i18n/client";
import common from "@/i18n/dict/common";

/** «Нет соединения» + «Повторить». Введённое на странице не теряется: страница не перезагружается. */
export function OfflineBanner() {
  const t = useT("common");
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
      {t.offline}
      <button onClick={() => setOffline(!navigator.onLine)}>{t.retry}</button>
    </div>
  );
}

/** Ошибка сети или сервера → человеческий текст на языке страницы. */
export function errorText(e: unknown): string {
  const t = common[pageLocale()];
  if (typeof navigator !== "undefined" && !navigator.onLine) return t.errNetwork;
  const m = (e as { message?: string })?.message ?? "";
  if (/fetch|network/i.test(m)) return t.errNetwork;
  return t.errGeneric;
}
