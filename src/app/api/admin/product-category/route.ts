import { NextRequest, NextResponse } from "next/server";
import { isAdminSessionValid } from "@/lib/adminAuth";
import { ensureSchemaOnce, getDb } from "@/lib/db";
import { PRODUCT_CATEGORIES } from "@/lib/productCategories";

export const dynamic = "force-dynamic";

/**
 * Schimbă categoria unui produs din admin și lasă un marker în `tags`
 * (`cat:<categorie>`), ca sync-ul ERP să nu suprascrie alegerea manuală.
 * Nu atinge stocul.
 */
export async function POST(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { uid?: string; category?: string };
  const uid = body.uid?.trim();
  const category = body.category?.trim();
  if (!uid || !category || !(PRODUCT_CATEGORIES as readonly string[]).includes(category)) {
    return NextResponse.json({ error: "Categorie invalidă." }, { status: 400 });
  }

  try {
    const sql = getDb();
    await ensureSchemaOnce(sql);
    const tag = `cat:${category}`;
    const rows = (await sql`
      UPDATE products
      SET category = ${category},
          tags = ARRAY(
            SELECT DISTINCT t
            FROM unnest(tags || ARRAY[${tag}]::text[]) AS t
            WHERE t NOT LIKE 'cat:%' OR t = ${tag}
          )
      WHERE uid = ${uid}
      RETURNING category, tags
    `) as { category: string; tags: string[] }[];

    if (rows.length === 0) {
      return NextResponse.json({ error: "Produs inexistent." }, { status: 404 });
    }

    return NextResponse.json(
      { ok: true, category: rows[0].category, tags: rows[0].tags },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[api/admin/product-category]", error);
    return NextResponse.json({ error: "Categoria nu a putut fi actualizată." }, { status: 500 });
  }
}
