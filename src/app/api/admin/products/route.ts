import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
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
  total: number;
};

/** Aceeași regulă ca pe site: produsul apare doar cu stoc și peste pragul de preț (sau aprobat manual). */
const VISIBLE = `(depot_stock > 0 AND (CASE WHEN promotion_price > 0 THEN promotion_price ELSE price END >= 35 OR show_below_min_price))`;

/**
 * Lista produselor pentru panoul de admin.
 * `scope=visible` (implicit) = exact ce e pe site; `scope=hidden` = ce e ascuns, ca să poată fi readus.
 */
export async function GET(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }
  try {
    const sql = getDb();
    const search = req.nextUrl.searchParams.get("search")?.trim() ?? "";
    const scope = req.nextUrl.searchParams.get("scope") === "hidden" ? "hidden" : "visible";
    const limit = Math.min(Math.max(Number(req.nextUrl.searchParams.get("limit")) || 60, 1), 200);
    const offset = Math.max(Number(req.nextUrl.searchParams.get("offset")) || 0, 0);

    const values: unknown[] = [];
    const conditions = [scope === "hidden" ? `NOT ${VISIBLE}` : VISIBLE];
    // Filtre doar pentru lista de ascunse (nu schimbă nimic în bază, doar interogarea).
    const reason = scope === "hidden" ? (req.nextUrl.searchParams.get("reason") ?? "") : "";
    if (reason === "stock") conditions.push("depot_stock > 0");
    else if (reason === "under") {
      conditions.push("(CASE WHEN promotion_price > 0 THEN promotion_price ELSE price END) < 35 AND NOT show_below_min_price");
    } else if (reason === "manual") {
      conditions.push("EXISTS (SELECT 1 FROM hidden_products h WHERE h.uid = products.uid)");
    }
    if (search) {
      values.push(`%${search}%`);
      conditions.push(`(name ILIKE $1 OR COALESCE(source_name, '') ILIKE $1 OR COALESCE(brand, '') ILIKE $1)`);
    }
    const where = `WHERE ${conditions.join(" AND ")}`;

    // O singură interogare: COUNT(*) OVER () dă totalul, fără un al doilea round-trip.
    const manual = (await sql.query(
      "SELECT COUNT(*)::int AS n FROM hidden_products"
    )) as { n: number }[];
    const rows = (await sql.query(
      `SELECT uid, name, COALESCE(source_name, name) AS source_name, brand, category,
              price, promotion_price,
              CASE WHEN promotion_price > 0 THEN promotion_price ELSE price END AS effective_price,
              depot_stock, show_below_min_price, image_url, has_image,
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
        // Câte produse sunt scoase manual din stoc (butonul din panou), separat de cele
        // care lipsesc doar pentru că au stoc 0 sau preț sub prag.
        manualHidden: Number(manual[0]?.n ?? 0),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[api/admin/products]", error);
    return NextResponse.json({ error: "Nu am putut încărca produsele." }, { status: 500 });
  }
}
