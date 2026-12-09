import { NextRequest, NextResponse } from "next/server";
import { getDb, ensureSchemaOnce } from "@/lib/db";
import { isAdminSessionValid } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

type AdminRow = {
  uid: string;
  name: string;
  source_name: string;
  brand: string | null;
  category: string | null;
  price: string;
  promotion_price: string;
  effective_price: string;
  depot_stock: string;
  show_below_min_price: boolean;
  manually_hidden: boolean;
  image_url: string | null;
  has_image: boolean;
  description_length: number;
  tags: string[] | null;
  total: number;
};

const PRICE = "(CASE WHEN promotion_price > 0 THEN promotion_price ELSE price END)";
/** Aceeași regulă ca pe site: produsul apare doar cu stoc și peste pragul de preț (sau aprobat manual). */
const VISIBLE = `(depot_stock > 0 AND (${PRICE} >= 35 OR show_below_min_price))`;

/**
 * Lista produselor pentru panoul de admin.
 * `scope=visible` (implicit) = exact ce e pe site; `scope=hidden` = ce e ascuns.
 * Filtre (doar citire, nu schimbă nimic): `search`, `reason` (listă: stock,under,manual),
 * `brand` (repetabil), `minPrice`, `maxPrice`.
 */
export async function GET(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }
  try {
    const sql = getDb();
    await ensureSchemaOnce(sql);
    const params = req.nextUrl.searchParams;
    const search = params.get("search")?.trim() ?? "";
    const scope = params.get("scope") === "hidden" ? "hidden" : "visible";
    const reasons = (params.get("reason") ?? "").split(",").filter(Boolean);
    const brands = params.getAll("brand").filter(Boolean);
    const minPrice = Number(params.get("minPrice"));
    const maxPrice = Number(params.get("maxPrice"));
    const limit = Math.min(Math.max(Number(params.get("limit")) || 60, 1), 200);
    const offset = Math.max(Number(params.get("offset")) || 0, 0);

    const values: unknown[] = [];
    const add = (value: unknown) => {
      values.push(value);
      return `$${values.length}`;
    };

    const scopeCondition = scope === "hidden" ? `NOT ${VISIBLE}` : VISIBLE;
    const conditions = [scopeCondition];

    if (scope === "hidden") {
      if (reasons.includes("stock")) conditions.push("depot_stock > 0");
      if (reasons.includes("under")) conditions.push(`${PRICE} < 35 AND NOT show_below_min_price`);
      if (reasons.includes("manual")) conditions.push("EXISTS (SELECT 1 FROM hidden_products h WHERE h.uid = products.uid)");
    }
    if (search) {
      const placeholder = add(`%${search}%`);
      conditions.push(`(name ILIKE ${placeholder} OR COALESCE(source_name, '') ILIKE ${placeholder} OR COALESCE(brand, '') ILIKE ${placeholder})`);
    }
    if (brands.length > 0) conditions.push(`brand = ANY(${add(brands)}::text[])`);
    const category = params.get("category")?.trim();
    if (category) conditions.push(`category = ${add(category)}`);
    if (params.get("minPrice") !== null && Number.isFinite(minPrice)) conditions.push(`${PRICE} >= ${add(minPrice)}`);
    if (params.get("maxPrice") !== null && Number.isFinite(maxPrice)) conditions.push(`${PRICE} <= ${add(maxPrice)}`);

    const where = `WHERE ${conditions.join(" AND ")}`;

    const manual = (await sql.query("SELECT COUNT(*)::int AS n FROM hidden_products")) as { n: number }[];
    const facetRows = (await sql.query(
      `SELECT brand, COUNT(*)::int AS count
       FROM products
       WHERE ${scopeCondition} AND brand IS NOT NULL AND brand <> 'Generic'
       GROUP BY brand ORDER BY brand ASC`
    )) as { brand: string; count: number }[];

    const rows = (await sql.query(
      `SELECT uid, name, COALESCE(source_name, name) AS source_name, brand, category,
              price, promotion_price, ${PRICE} AS effective_price,
              depot_stock, show_below_min_price, image_url, has_image, tags,
              EXISTS (SELECT 1 FROM hidden_products h WHERE h.uid = products.uid) AS manually_hidden,
              length(COALESCE(description, '')) AS description_length,
              COUNT(*) OVER ()::int AS total
       FROM products ${where}
       ORDER BY name ASC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, limit, offset]
    )) as AdminRow[];

    return NextResponse.json(
      {
        items: rows.map(({ total, ...rest }) => rest),
        total: Number(rows[0]?.total ?? 0),
        manualHidden: Number(manual[0]?.n ?? 0),
        brands: facetRows,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[api/admin/products]", error);
    return NextResponse.json({ error: "Nu am putut încărca produsele." }, { status: 500 });
  }
}
