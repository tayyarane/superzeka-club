import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { publishArticleToX } from "@/lib/x-client";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  let articleId = "";
  try {
    const body = (await request.json()) as { articleId?: unknown };
    articleId = typeof body.articleId === "string" ? body.articleId.trim() : "";
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  if (!articleId) {
    return NextResponse.json(
      { error: "`articleId` alanı zorunludur." },
      { status: 400 }
    );
  }

  const result = await publishArticleToX(supabase, articleId, { mode: "manual" });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error || result.reason || "X paylaşımı yapılamadı.",
        skipped: Boolean(result.skipped),
        tweetId: result.tweetId,
      },
      { status: result.skipped ? 409 : 502 }
    );
  }

  return NextResponse.json(result);
}
