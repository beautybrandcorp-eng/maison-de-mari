import type { Metadata } from "next";
import { PHOTO } from "@/data/photos";
import { notFound } from "next/navigation";
import { PerfumeShelf } from "@/components/ui/perfume-shelf";
import { aromas, getAroma } from "@/data/aromas";
import { JsonLd } from "@/components/ui/json-ld";

const SITE = "https://maison-de-mari.github.io";

/** Своя страница у каждого аромата: та же витрина-полки, но окно аромата открыто сразу — этой ссылкой делятся */
export function generateStaticParams() {
  return aromas.map((a) => ({ slug: a.slug }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const a = getAroma(slug);
  if (!a) return {};
  const title = `${a.brand} ${a.name} — Maison De Mari`;
  const description = a.description.ru;
  const image = PHOTO.has(slug) ? `/photos/${slug}.webp` : `/models/${slug}-front.webp`;
  return {
    title,
    description,
    alternates: { canonical: `/aromaty/${slug}/` },
    openGraph: { title, description, url: `/aromaty/${slug}/`, siteName: "Maison De Mari", locale: "ru_RU", type: "website", images: [{ url: image, alt: `${a.brand} ${a.name}` }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function AromaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = getAroma(slug);
  if (!a) notFound();
  const url = `${SITE}/aromaty/${slug}/`;
  // цены как на витрине: распив в сумах, флакон под заказ в долларах; «по запросу» — без цены
  const offers = [
    ...(a.usd ? [] : a.ask ? [] : (a.variants ?? (a.price ? [{ label: "10 ml", price: a.price }] : [])).map((v) => ({ name: `Распив ${v.label}`, price: v.price, priceCurrency: "UZS" }))),
    ...(a.usd ?? []).map((u) => ({ name: `Флакон ${u.label}`, price: u.usd, priceCurrency: "USD" })),
  ].map((o) => ({ "@type": "Offer", ...o, url, seller: { "@type": "Organization", name: "Maison De Mari" } }));
  return (
    <main id="main" tabIndex={-1} className="pt-10 outline-none sm:pt-14">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: `${a.brand} ${a.name}`,
          brand: { "@type": "Brand", name: a.brand },
          description: a.description.ru,
          image: `${SITE}${PHOTO.has(slug) ? `/photos/${slug}.webp` : `/models/${slug}-front.webp`}`,
          url,
          ...(offers.length ? { offers } : {}),
        }}
      />
      <PerfumeShelf initial={slug} />
    </main>
  );
}
