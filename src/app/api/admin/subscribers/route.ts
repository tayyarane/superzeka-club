import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY veya NEXT_PUBLIC_SUPABASE_URL tanımlı değil.",
        subscribers: [],
        total: 0,
      },
      { status: 503 }
    );
  }

  try {
    const { data, error, count } = await supabase
      .from("subscribers")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .limit(1000);

    if (error) {
      console.error("[/api/admin/subscribers GET] Supabase hatası:", error);
      return NextResponse.json(
        { error: error.message || "Abone listesi yüklenemedi." },
        { status: 500 }
      );
    }

    const subscribers = data ?? [];
    return NextResponse.json({
      subscribers,
      total: typeof count === "number" ? count : subscribers.length,
    });
  } catch (err) {
    console.error("[/api/admin/subscribers GET] Beklenmeyen hata:", err);
    return NextResponse.json(
      { error: "Abone listesi alınırken beklenmeyen hata oluştu." },
      { status: 500 }
    );
  }
}
