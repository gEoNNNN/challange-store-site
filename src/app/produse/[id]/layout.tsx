import type { Metadata } from "next";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { PRODUCTS } from "../productsData";

type ProductRow = {
  uid: string;
  name: string;
  price: string;
  promotion_price: string;
  brand: string | null;
  category: string | null;
  description: string | null;
  has_image: boolean;
  image_url: string | null;
};

type SeoProduct = {
  key: string;
  name: string;
  description: string;
  brand: string | null;
  category: string | null;
  image: string;
  price: number;
};

// O singură citire per request, partajată între metadata și JSON-LD.
const getDbProduct = cache(async (uid: string): Promise<ProductRow | null> => {
  try {
    const sql = getDb();
    const rows = (await sql`
      SELECT uid, name, price, promotion_price, brand, category, description, has_image, image_url
      FROM products
      WHERE uid = ${uid} AND depot_stock > 0
      LIMIT 1
    `) as ProductRow[];
    return rows[0] ?? null;
  } catch (error) {
    console.error("[produs/seo] produsul nu a putut fi citit:", error);
    return null;
  }
});

function absoluteImage(raw: string | null | undefined, fallback: string) {
  const value = raw?.trim();
  if (value && /^https?:\/\//i.test(value)) return value;
  if (value?.startsWith("/")) return `${SITE_URL}${value}`;
  return fallback;
}

/** Produsul din DB (UID) sau, pentru URL-urile vechi numerice, din catalogul static. */
const getSeoProduct = cache(async (id: string): Promise<SeoProduct | null> => {
  const row = await getDbProduct(id);
  if (row) {
    const promo = Number(row.promotion_price);
    return {
      key: row.uid,
      name: row.name,
      description: (row.description || row.name).replace(/\s+/g, " ").trim(),
      brand: row.brand,
      category: row.category,
      image: absoluteImage(
        row.image_url,
        row.has_image
          ? `${SITE_URL}/api/product-image/${row.uid}`
          : `${SITE_URL}/og-image.png`,
      ),
      price: promo > 0 ? promo : Number(row.price),
    };
  }

  const legacy = /^\d+$/.test(id) ? PRODUCTS.find((p) => String(p.id) === id) : undefined;
  if (!legacy) return null;
  return {
    key: String(legacy.id),
    name: legacy.name,
    description: `${legacy.brand}, importat din ${legacy.country}. ${legacy.description}`.replace(/\s+/g, " ").trim(),
    brand: legacy.brand,
    category: legacy.category,
    image: absoluteImage(legacy.img, `${SITE_URL}/og-image.png`),
    price: legacy.price,
  };
});

function metaDescription(product: SeoProduct) {
  const text = `${product.description} Preț: ${product.price} MDL. Livrare în 24h în Chișinău și în toată Moldova.`.replace(/\s+/g, " ").trim();
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}

export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> },
): Promise<Metadata> {
  const { id } = await params;
  const product = await getSeoProduct(id);
  if (!product) return {};

  const description = metaDescription(product);
  const url = `${SITE_URL}/produse/${product.key}`;

  return {
    title: `${product.name} — ${product.price} MDL`,
    description,
    keywords: [
      product.name,
      ...(product.brand ? [`${product.brand} Moldova`, `${product.brand} Chișinău`] : []),
      ...(product.category ? [`${product.category} importate Chișinău`] : []),
    ],
    alternates: { canonical: `/produse/${product.key}` },
    openGraph: {
      type: "website",
      url,
      siteName: SITE_NAME,
      title: `${product.name} | Challenge Store`,
      description,
      images: [{ url: product.image, alt: product.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} | Challenge Store`,
      description,
      images: [product.image],
    },
  };
}

export default async function ProductLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await getSeoProduct(id);
  const url = product ? `${SITE_URL}/produse/${product.key}` : null;

  const jsonLd = product && url
    ? {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Product",
            "@id": `${url}#product`,
            name: product.name,
            description: product.description,
            sku: product.key,
            image: [product.image],
            category: product.category || undefined,
            brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
            offers: {
              "@type": "Offer",
              url,
              priceCurrency: "MDL",
              price: product.price,
              availability: "https://schema.org/InStock",
              itemCondition: "https://schema.org/NewCondition",
              seller: { "@id": `${SITE_URL}/#store` },
            },
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Acasă", item: SITE_URL },
              { "@type": "ListItem", position: 2, name: "Produse", item: `${SITE_URL}/produse` },
              { "@type": "ListItem", position: 3, name: product.name, item: url },
            ],
          },
        ],
      }
    : null;

  return (
    <>
      {children}
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
    </>
  );
}
