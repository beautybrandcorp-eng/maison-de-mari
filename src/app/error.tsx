"use client";

import { useEffect, useState } from "react";
import { SectionHead } from "@/components/ui/section-head";
import { autoReload, canAutoReload } from "@/lib/reload-once";

const btn = "inline-flex min-h-11 items-center justify-center rounded-full px-6 text-[14px] tracking-[0.04em] transition-colors";

/**
 * Страница не загрузилась (чаще всего — вкладка открыта до обновления сайта): сначала тихо перезагружаемся один раз,
 * не помогло — понятный экран по-русски вместо белой английской заглушки Next.js.
 */
export default function PageError({ error }: { error: unknown; retry: () => void }) {
  const [reloading] = useState(canAutoReload);
  useEffect(() => {
    if (reloading) autoReload();
    else console.error(error);
  }, [reloading, error]);

  if (reloading) return <main id="main" className="min-h-dvh" aria-busy="true" />;
  return (
    <main id="main" tabIndex={-1} className="mx-auto max-w-[640px] px-6 pb-24 pt-32 text-center outline-none sm:pt-40">
      <SectionHead id="err-title" as="h1" eyebrow="Что-то пошло не так" title="Страница не загрузилась" />
      <p className="mt-8 rounded-3xl bg-card/90 px-6 py-5 text-[16px] leading-relaxed text-ink/80 ring-1 ring-gold/25 backdrop-blur-md">
        Обновите страницу — обычно этого достаточно. Если не помогло, напишите нам в Telegram.
      </p>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => location.reload()} className={`${btn} bg-ink text-night hover:bg-ink/85`}>
          Обновить страницу
        </button>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- полная загрузка: переход внутри устаревшей вкладки упал бы снова */}
        <a href="/" className={`${btn} ring-1 ring-gold/50 text-ink hover:bg-gold/10`}>
          На главную
        </a>
        <a href="https://t.me/Maisondemari" target="_blank" rel="noopener" className={`${btn} ring-1 ring-gold/50 text-ink hover:bg-gold/10`}>
          Telegram @Maisondemari
        </a>
      </div>
    </main>
  );
}
