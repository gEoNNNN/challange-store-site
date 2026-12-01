import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isAdminSessionValid } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

/**
 * Scoate manual un produs din stoc (depot_stock = 0) → dispare de pe site.
 * Nu ținem un flag de override: următorul sync scrie stocul real din ERP,
 * deci produsul reapare singur cu cantitatea nouă (ex. 4).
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
    const rows = (await sql`
      UPDATE products
      SET depot_stock = 0, updated_at = NOW()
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
