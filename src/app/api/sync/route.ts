import { NextRequest, NextResponse } from "next/server";
import { after } from "next/server";
import { getDb, ensureSchemaOnce } from "@/lib/db";
import { inferProductBrand, inferProductCategory, normalizeProductName } from "@/lib/productNormalization";
import { enrichProduct } from "@/lib/productImages";
import productMedia from "@/lib/productMedia.json";

interface MediaEntry {
  image: string | null;
  description: string | null;
}
const MEDIA = productMedia as Record<string, MediaEntry>;

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SE_URL = "https://eservicii.md/WebExportService/1025600025386/json";
const AUTH = "Basic " + Buffer.from("CGCAPITAL:1;7\\/6#Gv&").toString("base64");
const ROOT_GROUP = "00000000-0000-0000-0000-000000000000";

const CHUNK_SIZE = 700;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minute

interface SEProduct {
  Uid: string;
  Name: string;
  Code: string;
  Price: number;
  PromotionPrice: number;
  Remain: number;
  Description: string | null;
  Brand: string;
  UnitName: string;
  Barcodes: string[] | null;
  Images?: { Image1?: boolean } | null;
}

export async function GET(req: NextRequest) {
  const secret =
    req.nextUrl.searchParams.get("secret") ??
    req.headers.get("authorization")?.replace("Bearer ", "");
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Răspunde imediat — sync-ul rulează în background după response
  after(async () => {
    await runSync();
  });

  return NextResponse.json({ ok: true, message: "Sync pornit în background" });
}

async function runSync() {
  const t0 = Date.now();
  const sql = getDb();

  try {
    await ensureSchemaOnce(sql);

    await sql`CREATE TABLE IF NOT EXISTS sync_cursor (id INT PRIMARY KEY, pos INT NOT NULL DEFAULT 0)`;
    await sql`INSERT INTO sync_cursor (id, pos) VALUES (1, 0) ON CONFLICT (id) DO NOTHING`;

    await sql`CREATE TABLE IF NOT EXISTS api_cache (
      key TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      cached_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;

    // Verifică cache-ul listei de produse (TTL = 30 min).
    // `total_count` = câte produse sunt în cache (cursorul le parcurge pe toate);
    // `in_stock_count` = câte au Remain > 0 (doar informativ, pentru log).
    const cacheRows = await sql`
      SELECT
        EXTRACT(EPOCH FROM (NOW() - cached_at)) * 1000 AS age_ms,
        (
          SELECT COUNT(*)::int
          FROM jsonb_array_elements(api_cache.data::jsonb) AS cached(product)
          WHERE COALESCE((cached.product->>'Remain')::numeric, 0) > 0
        ) AS in_stock_count,
        jsonb_array_length(data::jsonb) AS total_count
      FROM api_cache WHERE key = 'products'
    ` as { age_ms: string; in_stock_count: number; total_count: number }[];

    // Cursor persistent
    const cursorRows = await sql`SELECT pos FROM sync_cursor WHERE id = 1`;
    let pos = Number((cursorRows as { pos: number }[])[0]?.pos ?? 0);
    let slice: SEProduct[];
    let inStockCount: number;

    if (cacheRows.length > 0 && Number(cacheRows[0].age_ms) < CACHE_TTL_MS) {
      inStockCount = Number(cacheRows[0].total_count);
      if (pos >= inStockCount) pos = 0;
      // Procesăm TOATE produsele din cache, nu doar cele cu Remain > 0: altfel cele
      // epuizate rămâneau cu stocul vechi, iar pasul final le punea brusc la 0
      // (catalogul „pulsea” la fiecare sync).
      const pageRows = await sql`
        SELECT cached.product
        FROM api_cache
        CROSS JOIN LATERAL jsonb_array_elements(api_cache.data::jsonb)
          WITH ORDINALITY AS cached(product, position)
        WHERE key = 'products'
        ORDER BY cached.position
        LIMIT ${CHUNK_SIZE} OFFSET ${pos}
      ` as { product: SEProduct }[];
      slice = pageRows.map((row) => row.product);
      console.log(`[sync] Cache hit: ${inStockCount} produse în cache (${Date.now() - t0}ms)`);
    } else {
      const res = await fetch(`${SE_URL}/GetAssortimentFromGroup?group=${ROOT_GROUP}`, {
        headers: { Authorization: AUTH },
      });
      if (!res.ok) throw new Error(`GetAssortimentFromGroup: ${res.status}`);
      const data = await res.json();
      const all: SEProduct[] = data.Assortiment ?? [];
      const inStock = all.filter((p) => p.Remain > 0);
      // Cursorul parcurge TOATЕ produsele (inclusiv epuizate), ca stocul lor să fie
      // actualizat la 0 în loc să rămână la valoarea veche.
      inStockCount = all.length;
      if (pos >= inStockCount) pos = 0;
      slice = all.slice(pos, pos + CHUNK_SIZE);

      const jsonStr = JSON.stringify(all);
      await sql`
        INSERT INTO api_cache (key, data, cached_at) VALUES ('products', ${jsonStr}, NOW())
        ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, cached_at = NOW()
      `;
      console.log(`[sync] API: ${all.length} total, ${inStock.length} cu stoc (${Date.now() - t0}ms)`);
    }

    const isLastChunk = pos + slice.length >= inStockCount;
    console.log(`[sync] Procesez ${slice.length} produse de la poziția ${pos}`);

    // UPSERT (batching paralel). Stocul vine din `Remain` = total pe toate depozitele:
    // varianta veche lua doar depozitul central și ascundea ~600 produse care aveau marfă
    // în magazine, deși ERP-ul le raporta pe stoc.
    const BATCH = 25;
    let upserted = 0;
    let failed = 0;
    const inserted: { uid: string; name: string; brand: string; description: string | null; imageUrl: string | null }[] = [];

    for (let i = 0; i < slice.length; i += BATCH) {
      const batch = slice.slice(i, i + BATCH);
      await Promise.all(
        batch.map(async (p) => {
          try {
            const depotStock = Number(p.Remain) > 0 ? Number(p.Remain) : 0;
            const media = MEDIA[p.Uid];
            const sourceName = p.Name.trim();
            const normalizedName = normalizeProductName(sourceName);
            const brand = inferProductBrand(sourceName, p.Brand);
            const category = inferProductCategory(sourceName);
            const description = media?.description || p.Description || null;
            const imageUrl = media?.image || null;

            const rows = (await sql`
              INSERT INTO products (uid, name, source_name, code, price, promotion_price, depot_stock, brand, category, description, unit_name, has_image, image_url, barcodes, updated_at)
              VALUES (${p.Uid}, ${normalizedName}, ${sourceName}, ${p.Code ?? null}, ${p.Price ?? 0}, ${p.PromotionPrice ?? 0}, ${depotStock}, ${brand}, ${category}, ${description}, ${p.UnitName ?? null}, ${p.Images?.Image1 === true}, ${imageUrl}, ${JSON.stringify(p.Barcodes ?? [])}, NOW())
              ON CONFLICT (uid) DO UPDATE SET
                name            = EXCLUDED.name,
                source_name     = EXCLUDED.source_name,
                code            = EXCLUDED.code,
                price           = EXCLUDED.price,
                promotion_price = EXCLUDED.promotion_price,
                -- Produs scos manual din stoc: cât timp ERP-ul raportează aceeași
                -- cantitate ca la momentul scoaterii, rămâne 0 (ascuns pe site).
                -- Când cantitatea se schimbă (ex. 10 → 4), apare cu valoarea nouă.
                -- ATENȚIE: referința se compară cu numărul calculat mai sus. Dacă se
                -- schimbă regula de stoc (alt depozit, altă sursă), produsele ascunse
                -- manual trebuie reancorate (stock_hidden_baseline = noua valoare),
                -- altfel sync-ul le face din nou vizibile.
                depot_stock     = CASE
                  WHEN products.stock_hidden_baseline IS NULL THEN EXCLUDED.depot_stock
                  WHEN EXCLUDED.depot_stock = products.stock_hidden_baseline THEN 0
                  ELSE EXCLUDED.depot_stock
                END,
                stock_hidden_baseline = CASE
                  WHEN products.stock_hidden_baseline IS NOT NULL
                   AND EXCLUDED.depot_stock = products.stock_hidden_baseline
                  THEN products.stock_hidden_baseline
                  ELSE NULL
                END,
                brand           = EXCLUDED.brand,
                category        = EXCLUDED.category,
                description     = COALESCE(NULLIF(EXCLUDED.description, ''), products.description),
                unit_name       = EXCLUDED.unit_name,
                has_image       = EXCLUDED.has_image,
                image_url       = COALESCE(products.image_url, EXCLUDED.image_url),
                barcodes        = EXCLUDED.barcodes,
                updated_at      = NOW()
              RETURNING (xmax = 0) AS inserted
            `) as { inserted: boolean }[];
            if (rows[0]?.inserted) {
              inserted.push({ uid: p.Uid, name: sourceName, brand, description, imageUrl });
            }
            upserted++;
          } catch (e) {
            failed++;
            console.error(`[sync] ✗ ${p.Uid}:`, e instanceof Error ? e.message : e);
          }
        })
      );
    }

    // La finalul ciclului: zero produsele dispărute din API
    let zeroed = 0;
    if (isLastChunk) {
      const result = await sql`
        UPDATE products
        SET depot_stock = 0
        WHERE depot_stock > 0 AND NOT EXISTS (
          SELECT 1
          FROM api_cache
          CROSS JOIN LATERAL jsonb_array_elements(api_cache.data::jsonb) AS cached(product)
          WHERE key = 'products'
            AND product->>'Uid' = products.uid
        )
      `;
      zeroed = (result as unknown as { count?: number }).count ?? 0;
    }

    // Produsele noi primesc descriere de pe net și imagine din Serper (max câteva pe rulare,
    // ca să nu depășim timpul funcției). Eșecul lor nu strică sync-ul.
    if (inserted.length > 0) {
      const MAX_ENRICH = 6;
      let enriched = 0;
      for (const item of inserted.slice(0, MAX_ENRICH)) {
        if (Date.now() - t0 > 40_000) break;
        try {
          await enrichProduct(item);
          enriched++;
        } catch (e) {
          console.error(`[sync] enrich ${item.uid}:`, e instanceof Error ? e.message : e);
        }
      }
      console.log(`[sync] produse noi: ${inserted.length}, îmbogățite: ${enriched}`);
    }

    const nextPos = isLastChunk ? 0 : pos + slice.length;
    await sql`UPDATE sync_cursor SET pos = ${nextPos} WHERE id = 1`;

    console.log(`[sync] ✅ DONE: ${pos}–${pos + slice.length} din ${inStockCount}, upserted: ${upserted}, failed: ${failed}, zeroed: ${zeroed}, ms: ${Date.now() - t0}`);
  } catch (err) {
    console.error(`[sync] ❌ Error după ${Date.now() - t0}ms:`, err);
  }
}
