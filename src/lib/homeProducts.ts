import { getDb } from "./db";
import type { Product } from "@/app/produse/productsData";

/**
 * Produsele de pe homepage, citite direct din DB în Server Component.
 *
 * De ce aici și nu în client: secțiunea „Produse alese" pornea goală și aștepta
 * 3 requesturi API la fiecare vizită. Acum HTML-ul vine cu produsele deja în el,
 * iar clientul primește aceleași liste ca props (fără flash gol).
 * Ordinea e deterministă, deci se afișează aceleași produse la fiecare accesare.
 */

export type HomeProducts = {
  top: Product[];
  news: Product[];
  exclusive: Product[];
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
};

const COLUMNS =
  "uid, name, price, promotion_price, depot_stock, brand, category, description, has_image, image_url";
const LIST_SIZE = 16;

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
    country: "Moldova",
    countryCode: "MD",
    rating: 5,
    reviews: 0,
    inStock: true,
    isNew: false,
    attributes: [],
    remain: Math.floor(Number(row.depot_stock)),
  };
}

export async function getHomeProducts(): Promise<HomeProducts> {
  try {
    const sql = getDb();
    const [firstRows, exclusiveRows] = (await Promise.all([
      sql.query(
        `SELECT ${COLUMNS} FROM products WHERE depot_stock > 0
           AND ((CASE WHEN promotion_price > 0 THEN promotion_price ELSE price END) >= 35 OR show_below_min_price)
         ORDER BY name ASC LIMIT ${LIST_SIZE * 2}`
      ),
      sql.query(
        `SELECT ${COLUMNS} FROM products
         WHERE depot_stock > 0
           AND ((CASE WHEN promotion_price > 0 THEN promotion_price ELSE price END) >= 35 OR show_below_min_price)
         ORDER BY (CASE WHEN promotion_price > 0 THEN promotion_price ELSE price END) DESC, name ASC
         LIMIT ${LIST_SIZE}`
      ),
    ])) as [Row[], Row[]];

    const top = firstRows.slice(0, LIST_SIZE).map(mapRow);
    const rest = firstRows.slice(LIST_SIZE, LIST_SIZE * 2);
    const news = (rest.length > 0 ? rest : firstRows.slice(0, LIST_SIZE)).map(mapRow);

    return { top, news, exclusive: exclusiveRows.map(mapRow) };
  } catch (error) {
    console.error("[home-products] nu am putut citi produsele:", error);
    return { top: [], news: [], exclusive: [] };
  }
}
