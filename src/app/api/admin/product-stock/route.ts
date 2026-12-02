import { NextRequest, NextResponse } from "next/server";
import { getDb, ensureSchemaOnce } from "@/lib/db";
import { isAdminSessionValid } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

/**
 * Scoate manual un produs din stoc (depot_stock = 0) → dispare de pe site.
 * Salvăm în `stock_hidden_baseline` valoarea pe care o avea produsul: sync-ul ține
 * produsul la 0 cât timp ERP-ul raportează același număr și îl readuce pe site
 * doar când numărul se schimbă (ex. 10 → 4), cu valoarea nouă.
 */
export async function POST(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { uid?: string };
  const uid = body.uid?.trim();
  if (!uid) {
    return NextResponse.json({ error: "Lipsește uid." }, { status: 400 });
  }

  try {
    const sql = getDb();
    await ensureSchemaOnce(sql);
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
