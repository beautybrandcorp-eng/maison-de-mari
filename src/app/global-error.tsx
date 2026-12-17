"use client";

import { useEffect, useState } from "react";
import { autoReload, canAutoReload } from "@/lib/reload-once";

/**
 * Ошибка в самой основе страницы (layout): свой документ без стилей сайта — поэтому оформление прямо здесь.
 * Как и app/error.tsx: сначала одна тихая перезагрузка, потом экран по-русски.
 */
export default function GlobalError({ error }: { error: unknown; retry: () => void }) {
  const [reloading] = useState(canAutoReload);
  useEffect(() => {
    if (reloading) autoReload();
    else console.error(error);
  }, [reloading, error]);

  return (
    <html lang="ru">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#f7f4ef", color: "#1f1914", fontFamily: "system-ui, sans-serif" }}>
        <title>Страница не загрузилась — Maison De Mari</title>
        {reloading ? null : (
          <main style={{ maxWidth: 520, padding: "48px 24px", textAlign: "center" }}>
            <h1 style={{ fontFamily: "'Times New Roman', Times, serif", fontWeight: 400, fontSize: 36, margin: 0 }}>Страница не загрузилась</h1>
            <p style={{ marginTop: 16, lineHeight: 1.6, color: "rgba(31,25,20,0.75)" }}>Обновите страницу — обычно этого достаточно.</p>
            <button
              type="button"
              onClick={() => location.reload()}
              style={{ marginTop: 24, minHeight: 44, padding: "0 24px", border: 0, borderRadius: 999, background: "#1f1914", color: "#f7f4ef", fontSize: 14, cursor: "pointer" }}
            >
              Обновить страницу
            </button>
          </main>
        )}
      </body>
    </html>
  );
}
