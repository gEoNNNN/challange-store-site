import { NextRequest, NextResponse } from "next/server";
import { getDb, ensureSchemaOnce } from "@/lib/db";
import { isAdminSessionValid } from "@/lib/adminAuth";
import { isProductTag } from "@/lib/productTags";

export const dynamic = "force-dynamic";

/** Pune sau scoate o etichetă sezonieră (ex. „craciun") pe un produs. */
export async function POST(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { uid?: string; tag?: string; active?: boolean };
  const uid = body.uid?.trim();
  const tag = body.tag?.trim() ?? "";
  const active = body.active === true;

  if (!uid || !isProductTag(tag)) {
    return NextResponse.json({ error: "Date invalide." }, { status: 400 });
  }

  try {
    const sql = getDb();
    await ensureSchemaOnce(sql);

    const rows = (active
      ? await sql`
          UPDATE products
          SET tags = CASE WHEN ${tag} = ANY(tags) THEN tags ELSE array_append(tags, ${tag}) END
          WHERE uid = ${uid}
          RETURNING tags
        `
      : await sql`
          UPDATE products
          SET tags = array_remove(tags, ${tag})
          WHERE uid = ${uid}
          RETURNING tags
        `) as { tags: string[] }[];

    if (rows.length === 0) {
      return NextResponse.json({ error: "Produs inexistent." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, tags: rows[0].tags ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/product-tags]", error);
    return NextResponse.json({ error: "Nu am putut actualiza eticheta." }, { status: 500 });
  }
}
