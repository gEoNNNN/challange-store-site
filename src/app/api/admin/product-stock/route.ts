import { NextRequest, NextResponse } from "next/server";
import { getDb, ensureSchemaOnce } from "@/lib/db";
import { isAdminSessionValid } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

/**
 * Ascunde / readuce un produs pe site.
 *
 * `action: "hide"` (implicit) → `depot_stock = 0` și salvăm în `stock_hidden_baseline`
 * cantitatea raportată de ERP: sync-ul ține produsul la 0 cât timp ERP-ul raportează
 * același număr și îl readuce singur pe site când numărul se schimbă (ex. 10 → 4).
 *
 * `action: "show"` → reface stocul din referință și aprobă produsul și sub pragul de preț.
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

    // Scoatere în bloc (selecție din panou): o singură interogare.
    if (uids.length > 0 && action === "hide") {
      const rows = (await sql`
        UPDATE products
        SET depot_stock = 0,
            stock_hidden_baseline = COALESCE(stock_hidden_baseline, depot_stock),
            updated_at = NOW()
        WHERE uid = ANY(${uids}::text[])
        RETURNING uid
      `) as { uid: string }[];
      return NextResponse.json({ ok: true, count: rows.length }, { headers: { "Cache-Control": "no-store" } });
    }

    if (!uid) {
      return NextResponse.json({ error: "Lipsește uid." }, { status: 400 });
    }

    if (action === "show") {
      const current = (await sql`
        SELECT depot_stock, stock_hidden_baseline FROM products WHERE uid = ${uid} LIMIT 1
      `) as { depot_stock: string; stock_hidden_baseline: string | null }[];
      const row = current[0];
      if (!row) return NextResponse.json({ error: "Produs inexistent." }, { status: 404 });
      // Fără stoc în ERP nu avem ce afișa; produsul apare singur când ERP-ul raportează unități.
      if (Number(row.depot_stock) <= 0 && row.stock_hidden_baseline === null) {
        return NextResponse.json(
          { error: "Produsul are 0 în ERP — apare singur pe site când revine stocul." },
          { status: 409 },
        );
      }
      await sql`
        UPDATE products
        SET depot_stock = COALESCE(stock_hidden_baseline, depot_stock),
            stock_hidden_baseline = NULL,
            show_below_min_price = TRUE,
            updated_at = NOW()
        WHERE uid = ${uid}
      `;
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const rows = (await sql`
      UPDATE products
      SET depot_stock = 0,
          stock_hidden_baseline = COALESCE(stock_hidden_baseline, depot_stock),
          updated_at = NOW()
      WHERE uid = ${uid}
      RETURNING uid
    `) as { uid: string }[];
    if (rows.length === 0) {
      return NextResponse.json({ error: "Produs inexistent." }, { status: 404 });
    }
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/product-stock]", error);
    return NextResponse.json({ error: "Nu am putut actualiza stocul." }, { status: 500 });
  }
}
