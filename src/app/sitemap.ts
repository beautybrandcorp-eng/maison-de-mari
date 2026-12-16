import type { MetadataRoute } from "next";
import { aromas } from "@/data/aromas";

export const dynamic = "force-static";

const SITE = "https://maison-de-mari.github.io";

/** карта сайта для Google и Яндекса: разделы и страница каждого аромата */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["/", "/aromaty/", "/vitrina/", "/poisk/", "/voprosy/"];
  return [
    ...pages.map((p) => ({ url: `${SITE}${p}`, changeFrequency: "weekly" as const, priority: p === "/" ? 1 : 0.8 })),
    ...aromas.map((a) => ({ url: `${SITE}/aromaty/${a.slug}/`, changeFrequency: "weekly" as const, priority: 0.7 })),
  ];
}
