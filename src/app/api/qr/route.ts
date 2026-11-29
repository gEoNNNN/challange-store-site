import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";

export const dynamic = "force-dynamic";

/** Generează PNG-ul unui cod QR pentru un text/URL (folosit la plata MIA QR). */
export async function GET(req: NextRequest) {
  const data = req.nextUrl.searchParams.get("data")?.trim();
  if (!data || data.length > 1000) {
    return new NextResponse(null, { status: 400 });
  }
  try {
    const png = await QRCode.toBuffer(data, {
      type: "png",
      width: 420,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0b1f14", light: "#ffffff" },
    });
    return new NextResponse(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch {
    return new NextResponse(null, { status: 500 });
  }
}
