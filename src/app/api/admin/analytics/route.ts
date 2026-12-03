import { NextRequest, NextResponse } from "next/server";
import { ensureSchemaOnce, getDb } from "@/lib/db";
import { isAdminSessionValid } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

interface ErpProduct {
  Uid: string;
  Name: string;
  Price: number;
  PromotionPrice: number;
  Remain: number;
  DateCreated?: string;
}

type DbRow = {
  uid: string;
  depot_stock: string;
  price: string;
  promotion_price: string;
  show_below_min_price: boolean;
  has_description: boolean;
  has_image: boolean;
  hidden: boolean;
};

const PRICE_FLOOR = 35;

function parseErpDate(value?: string) {
  const match = /\/Date\((\d+)/.exec(value ?? "");
  return match ? new Date(Number(match[1])) : null;
}

function visible(row: DbRow | undefined) {
  if (!row || row.hidden) return false;
  const price = Number(row.promotion_price) > 0 ? Number(row.promotion_price) : Number(row.price);
  return Number(row.depot_stock) > 0 && (price >= PRICE_FLOOR || row.show_below_min_price);
}

/** Ce vede panoul de analitics: starea ERP (din cache-ul sync-ului) vs starea site-ului. */
export async function GET(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }

  try {
    const sql = getDb();
    await ensureSchemaOnce(sql);
    const days = Math.min(Math.max(Number(req.nextUrl.searchParams.get("days")) || 30, 1), 365);

    const cache = (await sql`
      SELECT data, EXTRACT(EPOCH FROM (NOW() - cached_at)) AS age_seconds
      FROM api_cache WHERE key = 'products'
    `) as { data: string; age_seconds: string }[];
    const erp: ErpProduct[] = cache[0] ? (JSON.parse(cache[0].data) as ErpProduct[]) : [];

    const rows = (await sql`
      SELECT p.uid, p.depot_stock, p.price, p.promotion_price, p.show_below_min_price,
             (p.description IS NOT NULL AND p.description <> '') AS has_description,
             (p.image_url IS NOT NULL AND p.image_url <> '') AS has_image,
             EXISTS (SELECT 1 FROM hidden_products h WHERE h.uid = p.uid) AS hidden
      FROM products p
    `) as DbRow[];
    const byUid = new Map(rows.map((row) => [row.uid, row]));

    const [cursor] = (await sql`SELECT pos FROM sync_cursor WHERE id = 1`) as { pos: number }[];
    const [lastSync] = (await sql`SELECT MAX(updated_at) AS at FROM products`) as { at: string | null }[];
    const [hiddenCount] = (await sql`SELECT COUNT(*)::int AS n FROM hidden_products`) as { n: number }[];

    const now = Date.now();
    const ageDays = (date: Date) => (now - date.getTime()) / 86_400_000;

    const newProducts = erp
      .map((product) => ({ product, created: parseErpDate(product.DateCreated) }))
      .filter((entry) => entry.created !== null && ageDays(entry.created) <= days)
      .sort((a, b) => (b.created as Date).getTime() - (a.created as Date).getTime())
      .map(({ product, created }) => {
        const row = byUid.get(product.Uid);
        const price = Number(row?.promotion_price ?? 0) > 0 ? Number(row!.promotion_price) : Number(row?.price ?? product.Price ?? 0);
        return {
          uid: product.Uid,
          name: product.Name,
          created: (created as Date).toISOString(),
          erpRemain: Number(product.Remain) || 0,
          price,
          stock: Number(row?.depot_stock ?? 0),
          inDb: Boolean(row),
          hidden: Boolean(row?.hidden),
          onSite: visible(row),
        };
      });

    // În ERP cu stoc, dar invizibil pe site — motivele, ca să se vadă ce lipsește.
    const missingFromSite = erp
      .filter((product) => Number(product.Remain) > 0 && !visible(byUid.get(product.Uid)))
      .map((product) => {
        const row = byUid.get(product.Uid);
        const price = Number(row?.promotion_price ?? 0) > 0 ? Number(row!.promotion_price) : Number(row?.price ?? product.Price ?? 0);
        return {
          uid: product.Uid,
          name: product.Name,
          erpRemain: Number(product.Remain) || 0,
          price,
          stock: Number(row?.depot_stock ?? 0),
          reason: !row
            ? "nu e în baza noastră"
            : row.hidden
              ? "scos manual din stoc"
              : Number(row.depot_stock) <= 0
                ? "stoc 0 în depozitul central"
                : `preț sub ${PRICE_FLOOR} lei`,
        };
      })
      .sort((a, b) => b.erpRemain - a.erpRemain);

    const erpUids = new Set(erp.map((product) => product.Uid));
    const siteVisible = rows.filter((row) => visible(row)).length;
    const hiddenByStock = rows.filter((row) => !row.hidden && Number(row.depot_stock) <= 0).length;
    const hiddenByPrice = rows.filter((row) => !row.hidden && Number(row.depot_stock) > 0 && !visible(row)).length;
    const missingDescriptions = rows.filter((row) => !row.has_description).length;
    const missingImages = rows.filter((row) => !row.has_image).length;

    return NextResponse.json(
      {
        erp: {
          total: erp.length,
          inStock: erp.filter((product) => Number(product.Remain) > 0).length,
          newInWindow: newProducts.length,
          notInDb: erp.filter((product) => !byUid.has(product.Uid)).length,
          removedFromErp: rows.filter((row) => !erpUids.has(row.uid)).length,
        },
        site: {
          total: rows.length,
          visible: siteVisible,
          hiddenManual: hiddenCount?.n ?? 0,
          hiddenByStock,
          hiddenByPrice,
          missingDescriptions,
          missingImages,
        },
        sync: {
          cacheAgeSeconds: cache[0] ? Math.round(Number(cache[0].age_seconds)) : null,
          cursor: cursor?.pos ?? 0,
          lastUpdate: lastSync?.at ?? null,
        },
        days,
        newProducts,
        missingTotal: missingFromSite.length,
        missingFromSite: missingFromSite.slice(0, 100),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[api/admin/analytics]", error);
    return NextResponse.json({ error: "Nu am putut calcula statisticile." }, { status: 500 });
  }
}
