import { after, NextRequest, NextResponse } from "next/server";
import { verifyMaibQrSignature } from "@/lib/maibQr";
import { markQrOrderPaid, notifyOrderById } from "@/lib/order-payments";

export const dynamic = "force-dynamic";

interface QrCallbackBody {
  result?: {
    qrId?: string;
    qrStatus?: string;
    payId?: string;
    orderId?: string;
    amount?: number;
    currency?: string;
    [key: string]: unknown;
  };
  signature?: string;
}

/** Webhook MIA QR: semnătura se calculează pe valorile din `result`. */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  if (rawBody.length > 50_000) return NextResponse.json({ ok: false }, { status: 413 });

  let body: QrCallbackBody;
  try {
    body = JSON.parse(rawBody) as QrCallbackBody;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const result = body.result;
  if (!result || !body.signature || !verifyMaibQrSignature(result, body.signature)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  if (result.qrStatus !== "Paid" || !result.qrId || !result.orderId) {
    return NextResponse.json({ ok: true });
  }

  try {
    const paid = await markQrOrderPaid({
      code: result.orderId,
      qrId: result.qrId,
      paymentId: result.payId ?? null,
      amount: Number(result.amount),
      currency: result.currency ?? "MDL",
    });
    if (!paid) return NextResponse.json({ ok: false }, { status: 404 });
    after(() => notifyOrderById(paid.orderId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[maib/qr/callback]", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false }, { status: 409 });
  }
}
