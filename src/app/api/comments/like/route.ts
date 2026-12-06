import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { isValidUuid } from "@/lib/community-utils";

interface LikePayload {
  id?: unknown;
}

export async function POST(request: Request) {
  let payload: LikePayload;
  try {
    payload = (await request.json()) as LikePayload;
  } catch {
    return NextResponse.json(
      { status: "error", message: "Geçersiz istek biçimi." },
      { status: 400 }
    );
  }

  if (!isValidUuid(payload.id)) {
    return NextResponse.json(
      { status: "error", message: "Geçerli bir yorum kimliği gerekli." },
      { status: 400 }
    );
  }

  const commentId = payload.id.trim();
  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { status: "fallback", id: commentId },
      { status: 200 }
    );
  }

  try {
    const { data: rpcCount, error: rpcError } = await supabase.rpc(
      "increment_comment_likes",
      { target_id: commentId }
    );

    if (!rpcError && typeof rpcCount === "number") {
      return NextResponse.json(
        { status: "success", id: commentId, likesCount: rpcCount },
        { status: 200 }
      );
    }

    // RPC henüz kurulmadıysa güvenli select + update fallback
    const { data: row, error: readErr } = await supabase
      .from("article_comments")
      .select("likes_count")
      .eq("id", commentId)
      .eq("status", "published")
      .maybeSingle();

    if (readErr || !row) {
      return NextResponse.json(
        { status: "error", message: "Yorum bulunamadı." },
        { status: 404 }
      );
    }

    const currentLikes =
      typeof (row as { likes_count?: unknown }).likes_count === "number"
        ? ((row as { likes_count: number }).likes_count)
        : 0;
    const nextLikes = currentLikes + 1;

    const { error: updateErr } = await supabase
      .from("article_comments")
      .update({ likes_count: nextLikes })
      .eq("id", commentId);

    if (updateErr) {
      console.error("[/api/comments/like] update hatası:", updateErr.message);
      return NextResponse.json(
        { status: "error", message: "Beğeni güncellenemedi." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { status: "success", id: commentId, likesCount: nextLikes },
      { status: 200 }
    );
  } catch (err) {
    console.error("[/api/comments/like] Beklenmeyen hata:", err);
    return NextResponse.json(
      { status: "error", message: "Bağlantı hatası oluştu." },
      { status: 500 }
    );
  }
}
