import type { MetadataRoute } from "next";
import { SITE_URL } from "../lib/site";
import { isSiteLocked } from "../lib/siteLock";
import { getDb } from "../lib/db";

// Sitemap-ul se regenerează la fiecare oră (produsele se schimbă din ERP).
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // An empty sitemap while the site is locked; crawlers must not find gated URLs.
  if (isSiteLocked()) return [];

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/produse`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/despre`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/recenzii`, changeFrequency: "weekly", priority: 0.7 },
    {
      url: `${SITE_URL}/termeni-si-conditii`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/politica-de-confidentialitate`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  try {
    const sql = getDb();
    // Exact aceleași reguli de vizibilitate ca pe site (stoc + prag de preț).
    const rows = (await sql.query(
      `SELECT uid FROM products
       WHERE depot_stock > 0
         AND ((CASE WHEN promotion_price > 0 THEN promotion_price ELSE price END) >= 35 OR show_below_min_price)
       ORDER BY uid`
    )) as { uid: string }[];

    const productRoutes: MetadataRoute.Sitemap = rows.map((row) => ({
      url: `${SITE_URL}/produse/${row.uid}`,
      changeFrequency: "daily",
      priority: 0.8,
    }));

    return [...staticRoutes, ...productRoutes];
  } catch (error) {
    // Dacă baza nu răspunde la generare, trimitem măcar paginile statice.
    console.error("[sitemap] produsele nu au putut fi citite:", error);
    return staticRoutes;
  }
}
