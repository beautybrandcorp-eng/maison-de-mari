import type { MetadataRoute } from "next";

export const dynamic = "force-static";

/** поисковикам: весь сайт, кроме админки, и где карта сайта */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin/"] }],
    sitemap: "https://maison-de-mari.github.io/sitemap.xml",
  };
}
