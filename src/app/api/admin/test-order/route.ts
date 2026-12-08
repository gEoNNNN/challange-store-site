import { randomBytes, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAdminSessionValid } from "@/lib/adminAuth";
import { getDb } from "@/lib/db";
import { createMaibCheckout } from "@/lib/maib";

export const dynamic = "force-dynamic";

type ProductRow = { uid: string; name: string; price: string; promotion_price: string };

function getPublicOrigin(req: NextRequest) {
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.NEXT_SITE_URL?.trim() ||
    process.env.NEXT_PUBLIC_BACKEND_URL?.trim();
  const requestOrigin = req.nextUrl.origin;
  if (!configured) return requestOrigin;
  const candidate = /^https?:\/\//i.test(configured) ? configured : `https://${configured}`;
  try {
    const url = new URL(candidate);
    if (process.env.NODE_ENV === "production" && ["localhost", "127.0.0.1"].includes(url.hostname)) {
      return requestOrigin;
    }
    return url.origin;
  } catch {
    return requestOrigin;
  }
}

function createTestCode() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `TEST-${date}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

/**
 * Comandă reală de test, de 1 MDL, cu plata pe card maib.
 * Scrie în DB (o comandă + o linie) și scade stocul cu 1; restul fluxului
 * (notificări + ERP) e cel normal, după confirmarea plății.
 */
export async function POST(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { email?: string; phone?: string };
  const email = body.email?.trim() ?? "";
  const phone = body.phone?.trim() || "+37360000000";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return NextResponse.json({ error: "Introdu un email valid pentru test." }, { status: 400 });
  }

  const sql = getDb();
  const orderId = randomUUID();
  const code = createTestCode();
  let stockTaken = false;
  let product: ProductRow | undefined;

  try {
    const products = (await sql`
      SELECT uid, name, price, promotion_price
      FROM products
      WHERE depot_stock > 0
        AND (CASE WHEN promotion_price > 0 THEN promotion_price ELSE price END) > 0
      ORDER BY (CASE WHEN promotion_price > 0 THEN promotion_price ELSE price END) ASC
      LIMIT 1
    `) as ProductRow[];
    product = products[0];
    if (!product) {
      return NextResponse.json({ error: "Nu există produse în stoc pentru test." }, { status: 409 });
    }

    await sql`
      INSERT INTO orders (
        id, code, customer_name, email, phone, address, city, comment,
        status, payment_method, payment_status, subtotal, shipping, total
      ) VALUES (
        ${orderId}, ${code}, 'Test Admin', ${email}, ${phone},
        'Test — nu livrați', 'Chișinău',
        'COMANDĂ DE TEST 1 MDL — nu pregătiți, nu livrați.',
        'awaiting_payment', 'maib', 'pending', 1, 0, 1
      )
    `;

    const inserted = (await sql`
      WITH updated AS (
        UPDATE products
        SET depot_stock = depot_stock - 1
        WHERE uid = ${product.uid} AND depot_stock >= 1
        RETURNING uid
      )
      INSERT INTO order_items (order_id, product_uid, product_name, unit_price, quantity, line_number)
      SELECT ${orderId}, uid, ${product.name}, 1, 1, 1 FROM updated
      RETURNING product_uid
    `) as { product_uid: string }[];
    if (inserted.length === 0) {
      throw new Error("Stocul produsului s-a epuizat.");
    }
    stockTaken = true;

    const origin = getPublicOrigin(req);
    const checkout = await createMaibCheckout({
      amount: 1,
      orderId: code,
      description: `Test 1 MDL ${code}`,
      orderAmount: 1,
      deliveryAmount: 0,
      items: [{
        externalId: product.uid,
        title: "Test 1 MDL",
        amount: 1,
        currency: "MDL",
        quantity: 1,
        displayOrder: 1,
      }],
      payer: {
        name: "Test Admin",
        email,
        phone: "+37360000000",
        ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined,
        userAgent: req.headers.get("user-agent") || undefined,
      },
      language: "ro",
      callbackUrl: `${origin}/api/payments/maib/callback`,
      successUrl: `${origin}/checkout/rezultat`,
      failUrl: `${origin}/checkout/rezultat`,
    });

    const checkoutUrl = new URL(checkout.checkoutUrl);
    if (checkoutUrl.protocol !== "https:") throw new Error("Invalid maib checkout URL");

    await sql`
      UPDATE orders
      SET maib_checkout_id = ${checkout.checkoutId}, maib_checkout_url = ${checkout.checkoutUrl}
      WHERE id = ${orderId}
    `;

    return NextResponse.json(
      { ok: true, code, checkoutUrl: checkout.checkoutUrl },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (stockTaken && product) {
      await sql`UPDATE products SET depot_stock = depot_stock + 1 WHERE uid = ${product.uid}`.catch(() => undefined);
    }
    await sql`DELETE FROM orders WHERE id = ${orderId}`.catch(() => undefined);
    console.error(
      "[/api/admin/test-order] Comanda de test nu a putut fi creată:",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json(
      { error: "Comanda de test nu a putut fi creată. Verifică logurile." },
      { status: 502 },
    );
  }
}
