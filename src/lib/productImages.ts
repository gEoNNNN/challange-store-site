import { createHash } from "node:crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { ensureSchemaOnce, getDb } from "@/lib/db";

/**
 * Căutare pe net (Serper) și stocare în R2 pentru produsele fără imagine/descriere,
 * plus utilitarele comune cu panoul de admin.
 */

const SERPER_TIMEOUT = 12_000;
const DOWNLOAD_TIMEOUT = 20_000;
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;

export interface ProductImageResult {
  url: string;
  title: string;
  source: string;
  width: number;
  height: number;
}

function serperKey() {
  const key = process.env.SERPER_API_KEY?.trim();
  if (!key) throw new Error("SERPER_API_KEY nu este setat.");
  return key;
}

async function serper(path: "images" | "search", body: Record<string, unknown>) {
  const response = await fetch(`https://google.serper.dev/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-KEY": serperKey() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(SERPER_TIMEOUT),
  });
  if (!response.ok) throw new Error(`Serper a răspuns ${response.status}.`);
  return response.json() as Promise<Record<string, unknown>>;
}

export async function searchProductImages(query: string, limit = 12): Promise<ProductImageResult[]> {
  const data = await serper("images", { q: `${query} product packaging`, gl: "us", hl: "en", num: limit });
  const images = (data.images ?? []) as { imageUrl?: string; title?: string; source?: string; imageWidth?: number; imageHeight?: number }[];
  return images
    .filter((image) => image.imageUrl)
    .filter((image) => (image.imageWidth ?? 0) >= 250 && (image.imageHeight ?? 0) >= 250)
    .map((image) => ({
      url: image.imageUrl as string,
      title: image.title ?? "",
      source: image.source ?? "",
      width: image.imageWidth ?? 0,
      height: image.imageHeight ?? 0,
    }));
}

/** Text curat dintr-un rezultat de căutare (entități HTML, taguri, spații). */
function cleanText(value: unknown): string {
  return String(value ?? "")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&#039;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Descriere scurtă de produs, căutată pe net: preferă knowledge panel-ul Google
 * (text curat, de tip enciclopedic), apoi răspunsul direct, apoi rezultatele organice.
 * Se ignoră textele de magazin („Buy … at …”, prețuri, coș) — nu vrem să promovăm alt retailer.
 */
export async function searchProductDescription(query: string): Promise<string | null> {
  const data = await serper("search", { q: query, gl: "md", hl: "ro", num: 5 });
  const candidates: string[] = [];
  const kg = data.knowledgeGraph as { description?: string } | undefined;
  const answer = data.answerBox as { snippet?: string; answer?: string } | undefined;
  const organic = (data.organic ?? []) as { snippet?: string }[];

  if (kg?.description) candidates.push(kg.description);
  if (answer?.snippet) candidates.push(answer.snippet);
  if (answer?.answer) candidates.push(answer.answer);
  candidates.push(...organic.map((item) => item.snippet ?? ""));

  const listingJunk = /\b(buy|cumpără|add to (cart|basket)|shop now|order online|free delivery|in stock|out of stock|price|preț|lei|£|\$|€)\b/i;
  for (const candidate of candidates.map(cleanText)) {
    if (candidate.length < 60 || listingJunk.test(candidate)) continue;
    if (/cookie|acceptă toate|accept all/i.test(candidate)) continue;
    return candidate.slice(0, 600);
  }
  return null;
}

async function downloadImage(url: string): Promise<Buffer> {
  const response = await fetch(url, {
    headers: {
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT),
  });
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok || !contentType.toLowerCase().startsWith("image/")) {
    throw new Error(`Imaginea nu a putut fi descărcată (${response.status}).`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0 || buffer.length > MAX_SOURCE_BYTES) {
    throw new Error("Dimensiunea imaginii este invalidă.");
  }
  return buffer;
}

/** Descarcă imaginea, o optimizează, o urcă pe R2 și o salvează pe produs. */
export async function storeProductImage(uid: string, imageUrl: string): Promise<string> {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  const publicUrl = process.env.R2_PUBLIC_URL?.trim()?.replace(/\/$/, "");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
    throw new Error("Configurarea R2 lipsește.");
  }

  const source = await downloadImage(imageUrl);
  const optimized = await sharp(source, { failOn: "none", limitInputPixels: 100_000_000 })
    .rotate()
    .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82, effort: 4 })
    .toBuffer();

  const hash = createHash("sha256").update(optimized).digest("hex").slice(0, 12);
  const key = `products/${uid}-${hash}.webp`;
  const url = `${publicUrl}/${key}`;

  const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  await s3.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: optimized,
    ContentType: "image/webp",
    CacheControl: "public, max-age=31536000, immutable",
  }));

  const sql = getDb();
  await ensureSchemaOnce(sql);
  await sql`
    UPDATE products
    SET image_url = ${url}, has_image = TRUE, updated_at = NOW()
    WHERE uid = ${uid}
  `;

  return url;
}

/**
 * Completează un produs nou: descriere de pe net dacă lipsește, imagine din Serper
 * dacă nu are. Nu suprascrie niciodată date existente.
 */
export async function enrichProduct(input: {
  uid: string;
  name: string;
  brand?: string | null;
  description: string | null;
  imageUrl: string | null;
}) {
  const sql = getDb();
  const query = [input.name, input.brand && input.brand !== "Generic" ? input.brand : ""]
    .filter(Boolean)
    .join(" ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&#039;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (!input.description) {
    const description = await searchProductDescription(query);
    if (description) {
      await sql`
        UPDATE products
        SET description = COALESCE(NULLIF(products.description, ''), ${description})
        WHERE uid = ${input.uid}
      `;
    }
  }

  if (!input.imageUrl) {
    const images = await searchProductImages(query, 6);
    if (images[0]) await storeProductImage(input.uid, images[0].url);
  }
}
