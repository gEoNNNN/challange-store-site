import { NextRequest, NextResponse } from "next/server";
import { isAdminSessionValid } from "@/lib/adminAuth";
import { sendOrderNotifications } from "@/lib/order-notifications";

export const dynamic = "force-dynamic";

/** Trimite o notificare de probă pe email + Telegram (fără comandă, fără plată). */
export async function POST(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { email?: string };
  const email = body.email?.trim() ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return NextResponse.json({ error: "Introdu un email valid pentru test." }, { status: 400 });
  }

  const failures = await sendOrderNotifications(
    {
      code: `TEST-${Date.now()}`,
      customerName: "Test Admin",
      email,
      phone: "+37360000000",
      address: "Test — nu livrați",
      city: "Chișinău",
      comment: "Mesaj de test trimis din panoul de admin.",
      subtotal: 1,
      shipping: 0,
      total: 1,
      paymentMethod: "maib",
      paidAt: new Date().toISOString(),
      items: [{ name: "Produs de test 1 MDL", unitPrice: 1, quantity: 1 }],
    },
    ["email", "telegram"],
  );

  return NextResponse.json(
    { ok: failures.length === 0, failures },
    { headers: { "Cache-Control": "no-store" } },
  );
}
