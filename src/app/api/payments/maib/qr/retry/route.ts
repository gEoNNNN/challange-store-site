import { NextRequest, NextResponse } from "next/server";
import { createMaibQr } from "@/lib/maibQr";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Regenerează codul QR pentru o comandă MIA QR existentă (după expirare sau eroare),
 * fără să rezerve din nou stocul.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { code?: string };
  const code = body.code?.trim();
  if (!code) return NextResponse.json({ ok: false, error: "Cod lipsă." }, { status: 400 });

  try {
    const sql = getDb();
    const rows = await sql`
      SELECT id, code, total, payment_status, stock_released_at
      FROM orders
      WHERE code = ${code} AND payment_method = 'mia_qr'
      LIMIT 1
    ` as { id: string; code: string; total: string; payment_status: string; stock_released_at: string | null }[];

    const order = rows[0];
    if (!order) return NextResponse.json({ ok: false, error: "Comanda nu există." }, { status: 404 });
    if (order.payment_status === "paid") return NextResponse.json({ ok: true, paid: true, code: order.code });
    if (order.stock_released_at) {
      return NextResponse.json(
        { ok: false, error: "Comanda a expirat și a fost anulată. Adaugă produsele din nou în coș." },
        { status: 409 },
      );
    }

    const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || process.env.NEXT_SITE_URL?.trim();
    let origin = req.nextUrl.origin;
    if (configuredOrigin) {
      try {
        const url = new URL(configuredOrigin);
        const isLocal = ["localhost", "127.0.0.1"].includes(url.hostname);
        if (!(process.env.NODE_ENV === "production" && isLocal)) origin = url.origin;
      } catch {}
    }
    const qr = await createMaibQr({
      orderId: order.code,
      amount: Number(order.total),
      description: `Comandă Challenge Store ${order.code}`,
      callbackUrl: `${origin}/api/payments/maib/qr/callback`,
    });

    await sql`
      UPDATE orders
      SET maib_qr_id = ${qr.qrId},
          maib_qr_url = ${qr.url},
          maib_qr_expires_at = ${qr.expiresAt},
          payment_status = 'pending'
      WHERE id = ${order.id}
    `;

    return NextResponse.json({ ok: true, qr: { url: qr.url, qrId: qr.qrId, expiresAt: qr.expiresAt } });
  } catch (error) {
    console.error("[maib/qr/retry]", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, error: "Codul QR nu a putut fi regenerat." }, { status: 502 });
  }
}
