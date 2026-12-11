import { NextResponse } from "next/server";
import { getCachedPublicBandishes } from "@/utils/supabase/cachedQueries";

export async function GET() {
  try {
    const data = await getCachedPublicBandishes();
    return NextResponse.json(
      { data },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
        },
      }
    );
  } catch (err) {
    console.error("/api/archive error:", err);
    return NextResponse.json(
      { error: "Failed to load archive" },
      { status: 500 }
    );
  }
}
