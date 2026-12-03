import { NextRequest, NextResponse } from "next/server";
import { getDb, ensureSchemaOnce } from "@/lib/db";
import { isAdminSessionValid } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

/**
 * Ascunde / readuce un produs pe site.
 *
 * Ascunderea se salvează în tabelul `hidden_products` (sursa de adevăr), deci nu se
 * pierde niciodată — sync-ul nu scrie în el și nu readuce produsul pe site.
 * `stock_before` ține stocul din momentul ascunderii, ca „Readu pe site" să-l refacă.
 */
export async function POST(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { uid?: string; uids?: unknown; action?: string };
  const action = body.action === "show" ? "show" : "hide";
  const uids = Array.isArray(body.uids)
    ? body.uids.filter((value): value is string => typeof value === "string" && value.length > 0 && value.length <= 128).slice(0, 500)
    : [];
  const uid = body.uid?.trim();

  if (uids.length === 0 && !uid) {
    return NextResponse.json({ error: "Lipsește uid." }, { status: 400 });
  }

  try {
    const sql = getDb();
    await ensureSchemaOnce(sql);

    // Scoatere în bloc (selecție din panou).
    if (uids.length > 0 && action === "hide") {
      await sql`
        INSERT INTO hidden_products (uid, stock_before)
        SELECT uid, depot_stock FROM products WHERE uid = ANY(${uids}::text[])
        ON CONFLICT (uid) DO NOTHING
      `;
      const rows = (await sql`
        UPDATE products SET depot_stock = 0, updated_at = NOW()
        WHERE uid = ANY(${uids}::text[])
        RETURNING uid
      `) as { uid: string }[];
      return NextResponse.json({ ok: true, count: rows.length }, { headers: { "Cache-Control": "no-store" } });
    }

    if (!uid) {
      return NextResponse.json({ error: "Lipsește uid." }, { status: 400 });
    }

    if (action === "show") {
      const removed = (await sql`
        DELETE FROM hidden_products WHERE uid = ${uid} RETURNING stock_before
      `) as { stock_before: string }[];
      const product = (await sql`
        SELECT depot_stock FROM products WHERE uid = ${uid} LIMIT 1
      `) as { depot_stock: string }[];
      if (product.length === 0) {
        return NextResponse.json({ error: "Produs inexistent." }, { status: 404 });
      }
      const restore = Math.max(Number(removed[0]?.stock_before ?? 0), Number(product[0].depot_stock) || 0);
      // Fără stoc în ERP nu avem ce afișa; produsul apare singur când ERP-ul raportează unități.
      if (restore <= 0) {
        if (removed.length > 0) {
          await sql`INSERT INTO hidden_products (uid, stock_before) VALUES (${uid}, 0) ON CONFLICT (uid) DO NOTHING`;
        }
        return NextResponse.json(
          { error: "Produsul are 0 în ERP — apare singur pe site când revine stocul." },
          { status: 409 },
        );
      }
      await sql`
        UPDATE products
        SET depot_stock = ${restore}, show_below_min_price = TRUE, updated_at = NOW()
        WHERE uid = ${uid}
      `;
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const inserted = (await sql`
      INSERT INTO hidden_products (uid, stock_before)
      SELECT uid, depot_stock FROM products WHERE uid = ${uid}
      ON CONFLICT (uid) DO NOTHING
      RETURNING uid
    `) as { uid: string }[];
    if (inserted.length === 0) {
      const exists = (await sql`SELECT 1 FROM products WHERE uid = ${uid} LIMIT 1`) as unknown[];
      if (exists.length === 0) {
        return NextResponse.json({ error: "Produs inexistent." }, { status: 404 });
      }
    }
    await sql`UPDATE products SET depot_stock = 0, updated_at = NOW() WHERE uid = ${uid}`;
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/product-stock]", error);
    return NextResponse.json({ error: "Nu am putut actualiza stocul." }, { status: 500 });
  }
}
