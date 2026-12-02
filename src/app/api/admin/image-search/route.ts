import { NextRequest, NextResponse } from "next/server";
import { isAdminSessionValid } from "@/lib/adminAuth";
import { searchProductImages } from "@/lib/productImages";

export const dynamic = "force-dynamic";

/** Caută imagini pe net cu Serper Images, ca în scriptul de reparație. */
export async function GET(req: NextRequest) {
  if (!isAdminSessionValid(req)) {
    return NextResponse.json({ error: "Neautentificat." }, { status: 401 });
  }
  const query = req.nextUrl.searchParams.get("q")?.trim();
  if (!query) return NextResponse.json({ error: "Lipsește căutarea." }, { status: 400 });
  if (!process.env.SERPER_API_KEY?.trim()) {
    return NextResponse.json({ error: "SERPER_API_KEY nu este setat." }, { status: 503 });
  }

  try {
    const images = await searchProductImages(query);
    return NextResponse.json({ images }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/admin/image-search]", error);
    return NextResponse.json({ error: "Căutarea a eșuat." }, { status: 502 });
  }
}
