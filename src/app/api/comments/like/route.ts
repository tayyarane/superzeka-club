import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getSupabaseClient } from "@/lib/supabase";
import { isValidUuid } from "@/lib/community-utils";

interface LikePayload {
  id?: unknown;
}

async function getOrderedClients(): Promise<Array<{ label: string; client: SupabaseClient }>> {
  const [admin, anon] = await Promise.all([
    getSupabaseAdminClient(),
    getSupabaseClient(),
  ]);
  const list: Array<{ label: string; client: SupabaseClient }> = [];
  if (admin) list.push({ label: "service_role", client: admin });
  if (anon) list.push({ label: "anon", client: anon });
  return list;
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
  const clients = await getOrderedClients();
  if (clients.length === 0) {
    return NextResponse.json(
      { status: "fallback", id: commentId },
      { status: 200 }
    );
  }

  let lastErrorCode = "LIKE_UPDATE_FAILED";
  let notFoundSeen = false;

  for (const { label, client } of clients) {
    try {
      const { data: rpcCount, error: rpcError } = await client.rpc(
        "increment_comment_likes",
        { target_id: commentId }
      );

      if (!rpcError && typeof rpcCount === "number") {
        return NextResponse.json(
          { status: "success", id: commentId, likesCount: rpcCount },
          { status: 200 }
        );
      }

      if (rpcError) {
        lastErrorCode = rpcError.code || "RPC_LIKE_ERROR";
        console.warn(`[/api/comments/like] RPC (${label}) uyarısı:`, {
          code: rpcError.code,
          message: rpcError.message,
        });
      }

      // RPC henüz kurulmadıysa güvenli select + update fallback
      const { data: row, error: readErr } = await client
        .from("article_comments")
        .select("likes_count")
        .eq("id", commentId)
        .eq("status", "published")
        .maybeSingle();

      if (readErr) {
        lastErrorCode = readErr.code || "DB_READ_ERROR";
        console.error(`[/api/comments/like] read (${label}) hatası:`, {
          code: readErr.code,
          message: readErr.message,
        });
        continue;
      }

      if (!row) {
        notFoundSeen = true;
        continue;
      }

      const currentLikes =
        typeof (row as { likes_count?: unknown }).likes_count === "number"
          ? (row as { likes_count: number }).likes_count
          : 0;
      const nextLikes = currentLikes + 1;

      const { error: updateErr } = await client
        .from("article_comments")
        .update({ likes_count: nextLikes })
        .eq("id", commentId);

      if (!updateErr) {
        return NextResponse.json(
          { status: "success", id: commentId, likesCount: nextLikes },
          { status: 200 }
        );
      }

      lastErrorCode = updateErr.code || "DB_UPDATE_ERROR";
      console.error(`[/api/comments/like] update (${label}) hatası:`, {
        code: updateErr.code,
        message: updateErr.message,
      });
    } catch (err) {
      lastErrorCode = "UNEXPECTED_EXCEPTION";
      console.error(`[/api/comments/like] (${label}) beklenmeyen hata:`, err);
    }
  }

  if (notFoundSeen && lastErrorCode === "LIKE_UPDATE_FAILED") {
    return NextResponse.json(
      { status: "error", errorCode: "NOT_FOUND", message: "Yorum bulunamadı." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      status: "error",
      errorCode: lastErrorCode,
      message: "Beğeni güncellenemedi.",
    },
    { status: 500 }
  );
}
