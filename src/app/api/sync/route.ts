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
const CENTER_DEPOT_UID = "1c92062a-d133-456e-966b-c89871e54b10";

const CHUNK_SIZE = 200;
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

interface RemainEntry {
  Count: number;
  StockUid: string;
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

    // Dacă lista ERP a venit greu (uneori durează ~40s), nu mai procesăm și bucata:
    // funcția are 60s și ar fi tăiată la mijloc. Bucata se ia la rularea următoare,
    // când lista vine din cache.
    const chunkSkipped = Date.now() - t0 > 25_000;
    const isLastChunk = !chunkSkipped && pos + slice.length >= inStockCount;
    console.log(`[sync] Procesez ${slice.length} produse de la poziția ${pos}`);

    // UPSERT (batching paralel).
    // Stocul: depozitul central pentru produsele cunoscute; produsele NOI numără toate
    // depozitele, ca marfa introdusă într-un magazin să apară pe site din prima.
    const BATCH = 25;
    let upserted = 0;
    let failed = 0;
    const inserted: { uid: string; name: string; brand: string; description: string | null; imageUrl: string | null }[] = [];

    /** Un produs: ia stocul (central + total) și face upsert. */
    async function syncProduct(p: SEProduct) {
      try {
        const r = await fetch(
          `${SE_URL}/GetAssortimentTotalRemains?aslUid=${p.Uid}`,
          { headers: { Authorization: AUTH } }
        );
        if (!r.ok) { failed++; return; }
        const d = await r.json();
        const remains = (d.Remains ?? []) as RemainEntry[];
        const center = remains
          .filter((x) => x.StockUid === CENTER_DEPOT_UID)
          .reduce((sum, x) => sum + (Number(x.Count) || 0), 0);
        const media = MEDIA[p.Uid];
        const sourceName = p.Name.trim();
        const normalizedName = normalizeProductName(sourceName);
        const brand = inferProductBrand(sourceName, p.Brand);
        const category = inferProductCategory(sourceName);
        const description = media?.description || p.Description || null;
        const imageUrl = media?.image || null;

        const rows = (await sql`
          INSERT INTO products (uid, name, source_name, code, price, promotion_price, depot_stock, brand, category, description, unit_name, has_image, image_url, barcodes, updated_at, first_seen_at)
          VALUES (${p.Uid}, ${normalizedName}, ${sourceName}, ${p.Code ?? null}, ${p.Price ?? 0}, ${p.PromotionPrice ?? 0},
            (SELECT CASE WHEN EXISTS (SELECT 1 FROM hidden_products h WHERE h.uid = ${p.Uid}) THEN 0 ELSE ${center} END),
            ${brand}, ${category}, ${description}, ${p.UnitName ?? null}, ${p.Images?.Image1 === true}, ${imageUrl}, ${JSON.stringify(p.Barcodes ?? [])}, NOW(), NOW())
          ON CONFLICT (uid) DO UPDATE SET
            name            = EXCLUDED.name,
            source_name     = EXCLUDED.source_name,
            code            = EXCLUDED.code,
            price           = EXCLUDED.price,
            promotion_price = EXCLUDED.promotion_price,
            -- Produs scos manual din stoc: sync-ul NU îl readuce niciodată.
            -- Tabelul hidden_products e sursa de adevăr, deci nu se poate pierde.
            depot_stock = CASE
              WHEN EXISTS (SELECT 1 FROM hidden_products h WHERE h.uid = products.uid) THEN 0
              ELSE ${center}
            END,
            brand           = EXCLUDED.brand,
            -- Categoria aleasă manual din admin (marker cat:) nu se suprascrie la sync.
            category        = CASE
              WHEN EXISTS (SELECT 1 FROM unnest(products.tags) t WHERE t LIKE 'cat:%')
                THEN products.category
              ELSE EXCLUDED.category
            END,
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
    }

    // Produsele care nu există încă în baza noastră se adaugă imediat, fără să aștepte
    // cursorul — altfel un produs nou putea sta ascuns un ciclu întreg (11 rulări).
    const erpUids = (await sql`
      SELECT cached.product->>'Uid' AS uid
      FROM api_cache
      CROSS JOIN LATERAL jsonb_array_elements(api_cache.data::jsonb) AS cached(product)
      WHERE key = 'products'
    `) as { uid: string }[];
    const known = new Set(((await sql`SELECT uid FROM products`) as { uid: string }[]).map((row) => row.uid));
    const freshUids = erpUids.map((row) => row.uid).filter((uid) => uid && !known.has(uid));

    if (freshUids.length > 0) {
      const freshRows = (await sql`
        SELECT cached.product
        FROM api_cache
        CROSS JOIN LATERAL jsonb_array_elements(api_cache.data::jsonb) AS cached(product)
        WHERE key = 'products' AND cached.product->>'Uid' = ANY(${freshUids}::text[])
      `) as { product: SEProduct }[];
      console.log(`[sync] Produse noi în ERP: ${freshRows.length} — le adaug imediat`);
      for (let i = 0; i < freshRows.length; i += BATCH) {
        await Promise.all(freshRows.slice(i, i + BATCH).map((row) => syncProduct(row.product)));
      }
    }

    if (chunkSkipped) {
      console.log(`[sync] Lista ERP a durat ${Date.now() - t0}ms — bucata ${pos} se procesează la rularea următoare`);
    } else {
      for (let i = 0; i < slice.length; i += BATCH) {
        await Promise.all(slice.slice(i, i + BATCH).map(syncProduct));
      }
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

    const nextPos = chunkSkipped ? pos : isLastChunk ? 0 : pos + slice.length;
    await sql`UPDATE sync_cursor SET pos = ${nextPos} WHERE id = 1`;

    console.log(`[sync] ✅ DONE: ${pos}–${pos + slice.length} din ${inStockCount}, upserted: ${upserted}, failed: ${failed}, zeroed: ${zeroed}, ms: ${Date.now() - t0}`);
  } catch (err) {
    console.error(`[sync] ❌ Error după ${Date.now() - t0}ms:`, err);
  }
}
