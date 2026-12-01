import { NextResponse } from "next/server";
import { ordersEnabled } from "@/lib/siteLock";

export const dynamic = "force-dynamic";

/** Starea comenzilor, citită la runtime (se schimbă din `ORDERS_ENABLED`, fără rebuild). */
export async function GET() {
  return NextResponse.json({ enabled: ordersEnabled() }, { headers: { "Cache-Control": "no-store" } });
}
