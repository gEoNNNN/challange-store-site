import { getDb } from "./db";
import type { Product } from "@/app/produse/productsData";
import { classifyProductCountry, COUNTRY_LABELS } from "./productCountry";

/**
 * Produsele de Crăciun de pe homepage (tagul „craciun" pus din admin),
 * citite direct din DB în Server Component ca să apară deja în HTML.
 * Ordinea e deterministă, deci se afișează aceleași produse la fiecare accesare.
 */

export type HomeProducts = {
  christmas: Product[];
};

type Row = {
  uid: string;
  name: string;
  price: string;
  promotion_price: string;
  depot_stock: string;
  brand: string | null;
  category: string | null;
  description: string | null;
  has_image: boolean;
  image_url: string | null;
  tags: string[] | null;
};

const COLUMNS =
  "uid, name, price, promotion_price, depot_stock, brand, category, description, has_image, image_url, tags";
const LIST_SIZE = 24;

function imageOf(row: Row) {
  if (row.image_url?.startsWith("/")) return row.image_url;
  if (row.image_url) {
    try {
      const url = new URL(row.image_url);
      if (url.protocol === "http:" || url.protocol === "https:") return row.image_url;
    } catch {}
  }
  return row.has_image ? `/api/product-image/${row.uid}` : "/img/candypack.png";
}

function mapRow(row: Row, index: number): Product {
  const price = Number(row.price);
  const promo = Number(row.promotion_price);
  const region = classifyProductCountry({
    name: row.name,
    brand: row.brand,
    description: row.description,
  });
  return {
    id: index + 1,
    uid: row.uid,
    name: row.name,
    price: promo > 0 ? promo : price,
    originalPrice: promo > 0 ? price : undefined,
    img: imageOf(row),
    description: row.description || row.name,
    fullDescription: row.description || row.name,
    brand: row.brand || "Generic",
    category: row.category || "Bomboane",
    country: COUNTRY_LABELS[region],
    countryCode: region,
    rating: 5,
    reviews: 0,
    inStock: true,
    isNew: false,
    attributes: [],
    remain: Math.floor(Number(row.depot_stock)),
    tags: row.tags ?? [],
  };
}

export async function getHomeProducts(): Promise<HomeProducts> {
  try {
    const sql = getDb();
    const rows = (await sql.query(
      `SELECT ${COLUMNS} FROM products
       WHERE depot_stock > 0
         AND ((CASE WHEN promotion_price > 0 THEN promotion_price ELSE price END) >= 35 OR show_below_min_price)
         AND tags @> ARRAY['craciun']::text[]
       ORDER BY name ASC
       LIMIT ${LIST_SIZE}`
    )) as Row[];

    return { christmas: rows.map(mapRow) };
  } catch (error) {
    console.error("[home-products] nu am putut citi produsele:", error);
    return { christmas: [] };
  }
}
