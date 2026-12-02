import { NextRequest, NextResponse } from "next/server";
import { isAdminSessionValid } from "@/lib/adminAuth";
import { storeProductImage } from "@/lib/productImages";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Descarcă imaginea aleasă, o optimizează și o urcă pe R2, apoi salvează URL-ul în DB. */
export async function POST(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { uid?: string; imageUrl?: string };
  const uid = body.uid?.trim();
  const imageUrl = body.imageUrl?.trim();
  if (!uid || !imageUrl) {
    return NextResponse.json({ error: "Lipsesc uid sau imageUrl." }, { status: 400 });
  }
  if (!/^https?:\/\//i.test(imageUrl)) {
    return NextResponse.json({ error: "URL invalid." }, { status: 400 });
  }

  try {
    const savedUrl = await storeProductImage(uid, imageUrl);
    return NextResponse.json({ ok: true, imageUrl: savedUrl }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/product-image]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Salvarea imaginii a eșuat." },
      { status: 502 }
    );
  }
}
