import { after, NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getMaibQr } from "@/lib/maibQr";
import { markQrOrderPaid, notifyOrderById, releaseOrderStock } from "@/lib/order-payments";

export const dynamic = "force-dynamic";

/**
 * Polling pentru plata MIA QR: întoarce starea comenzii și, dacă QR-ul a fost plătit,
 * o marchează ca achitată (webhook-ul rămâne calea principală, asta e plasa de siguranță).
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code")?.trim();
  if (!code) return NextResponse.json({ status: "invalid" }, { status: 400 });

  try {
    const sql = getDb();
    const rows = await sql`
      SELECT id, code, total, payment_status, maib_qr_id, stock_released_at
      FROM orders
      WHERE code = ${code} AND payment_method = 'mia_qr'
      LIMIT 1
    ` as { id: string; code: string; total: string; payment_status: string; maib_qr_id: string | null; stock_released_at: string | null }[];

    const order = rows[0];
    if (!order) return NextResponse.json({ status: "not_found" }, { status: 404 });
    if (order.payment_status === "paid") return NextResponse.json({ status: "paid", code: order.code });
    if (!order.maib_qr_id) return NextResponse.json({ status: "pending", code: order.code });

    const qr = await getMaibQr(order.maib_qr_id);

    if (qr.status === "Paid") {
      const result = await markQrOrderPaid({
        code: order.code,
        qrId: order.maib_qr_id,
        amount: Number(order.total),
        currency: "MDL",
      });
      after(() => notifyOrderById(result?.orderId ?? order.id));
      return NextResponse.json({ status: "paid", code: order.code });
    }

    if (qr.status === "Expired" || qr.status === "Cancelled") {
      if (!order.stock_released_at) await releaseOrderStock(order.id, qr.status.toLowerCase());
      return NextResponse.json({ status: "failed", code: order.code });
    }

    return NextResponse.json({ status: "pending", code: order.code, expiresAt: qr.expiresAt ?? null });
  } catch (error) {
    console.error("[maib/qr/status]", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "pending" }, { status: 200 });
  }
}
