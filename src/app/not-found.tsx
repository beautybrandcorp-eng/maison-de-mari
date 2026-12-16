import type { Metadata } from "next";
import Link from "next/link";
import { SectionHead } from "@/components/ui/section-head";

export const metadata: Metadata = {
  title: "Страница не найдена — Maison De Mari",
  robots: { index: false },
};

const btn =
  "inline-flex min-h-11 items-center justify-center rounded-full px-6 text-[14px] tracking-[0.04em] transition-colors";

/** 404: старая или ошибочная ссылка — ведём к ароматам, поиску и в Telegram */
export default function NotFound() {
  return (
    <main id="main" tabIndex={-1} className="mx-auto max-w-[640px] px-6 pb-24 pt-32 text-center outline-none sm:pt-40">
      <SectionHead id="nf-title" as="h1" eyebrow="Ошибка 404" title="Такой страницы нет" />
      <p className="mt-8 rounded-3xl bg-card/90 px-6 py-5 text-[16px] leading-relaxed text-ink/80 ring-1 ring-gold/25 backdrop-blur-md">
        Возможно, ссылка устарела или в адресе опечатка. Аромат можно найти в каталоге или через поиск, а если не получится — напишите нам в Telegram.
      </p>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Link href="/aromaty/" className={`${btn} bg-ink text-night hover:bg-ink/85`}>
          Все ароматы
        </Link>
        <Link href="/poisk/" className={`${btn} ring-1 ring-gold/50 text-ink hover:bg-gold/10`}>
          Поиск
        </Link>
        <a href="https://t.me/Maisondemari" target="_blank" rel="noopener" className={`${btn} ring-1 ring-gold/50 text-ink hover:bg-gold/10`}>
          Telegram @Maisondemari
        </a>
      </div>
    </main>
  );
}
