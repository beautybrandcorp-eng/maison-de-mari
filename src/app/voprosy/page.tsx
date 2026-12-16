import type { Metadata } from "next";
import Link from "next/link";
import { SectionHead } from "@/components/ui/section-head";
import { JsonLd } from "@/components/ui/json-ld";

export const metadata: Metadata = {
  title: "Вопросы и ответы — Maison De Mari",
  description: "Что такое распив, как заказать, доставка по Ташкенту, флаконы под заказ, оплата, обмен и возврат.",
  alternates: { canonical: "/voprosy/" },
};

const TG = "https://t.me/Maisondemari";

/** подложка под текстом поверх фонового рельефа */
const PANEL = "rounded-3xl bg-card/90 shadow-[0_22px_48px_-30px_rgba(70,45,20,0.45)] ring-1 ring-gold/25 backdrop-blur-md";

/**
 * Частые вопросы. Только то, что бутик уже говорит на сайте: распив 5 и 10 мл в сумах, флаконы под заказ в долларах,
 * заказ уходит в Telegram @Maisondemari, доставка по Ташкенту, стоимость, сроки, оплату и условия обмена называет менеджер.
 */
const QA: { q: string; a: string }[] = [
  {
    q: "Что такое распив?",
    a: "Это аромат в маленьком флаконе на 5 или 10 мл. Так можно познакомиться с ароматом и поносить его несколько дней, прежде чем брать полный флакон.",
  },
  {
    q: "Какие объёмы и в какой валюте цены?",
    a: "Распив — 5 и 10 мл, цены в сумах. Полные флаконы мы привозим под заказ, их цена в долларах. У некоторых ароматов цена указана «по запросу» — её назовёт менеджер в Telegram.",
  },
  {
    q: "Как оформить заказ?",
    a: "Выберите аромат и объём, положите в корзину и оформите заказ. Он придёт нам сообщением в Telegram @Maisondemari, и менеджер подтвердит наличие, доставку и оплату. Можно и сразу написать нам в Telegram.",
  },
  {
    q: "Как работает доставка?",
    a: "Доставляем по Ташкенту. Стоимость и время доставки менеджер назовёт, когда подтвердит заказ.",
  },
  {
    q: "Сколько ждать полный флакон?",
    a: "Флаконы мы привозим под заказ. Срок привоза менеджер назовёт, когда вы оформите заказ.",
  },
  {
    q: "Как оплатить?",
    a: "Способ оплаты менеджер подтвердит вместе с заказом в Telegram.",
  },
  {
    q: "Можно ли обменять или вернуть заказ?",
    a: "После заказа сайт выдаёт чек с QR-кодом. Сохраните его: по чеку менеджер найдёт заказ. Условия обмена и возврата менеджер уточнит в Telegram.",
  },
  {
    q: "Как выбрать аромат, если не знаю, что взять?",
    a: "Загляните в каталог ароматов или в 3D-витрину, где флаконы можно рассмотреть со всех сторон. Начать удобно с распива на 5 мл. А если остались вопросы — напишите нам в Telegram.",
  },
];

export default function FaqPage() {
  return (
    <main id="main" tabIndex={-1} className="mx-auto max-w-[760px] px-6 pb-24 pt-28 outline-none sm:pt-36">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: QA.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
        }}
      />
      <SectionHead id="faq-title" as="h1" eyebrow="Покупателям" title="Вопросы и ответы" />
      {/* светлая подложка: рельеф с цветами не мешает читать */}
      <div className={`mt-14 divide-y divide-gold/25 px-5 sm:px-8 ${PANEL}`}>
        {QA.map((x) => (
          <details key={x.q} className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-4 font-serif text-[clamp(1.15rem,2.2vw,1.35rem)] text-ink [&::-webkit-details-marker]:hidden">
              {x.q}
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full text-gold ring-1 ring-gold/40 transition-transform duration-300 group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="pb-6 pr-12 text-[15px] leading-relaxed text-ink/80">{x.a}</p>
          </details>
        ))}
      </div>
      <div className={`mt-10 px-5 py-8 text-center ${PANEL}`}>
        <p className="text-[15px] text-soft">Не нашли ответа?</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <a href={TG} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-full bg-ink px-6 text-[14px] tracking-[0.04em] text-night transition-colors hover:bg-ink/85">
            Написать в Telegram
          </a>
          <Link href="/aromaty/" className="inline-flex min-h-11 items-center rounded-full px-6 text-[14px] tracking-[0.04em] text-ink ring-1 ring-gold/50 transition-colors hover:bg-gold/10">
            Смотреть ароматы
          </Link>
        </div>
      </div>
    </main>
  );
}
