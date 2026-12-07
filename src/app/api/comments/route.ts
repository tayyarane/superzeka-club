import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getSupabaseClient } from "@/lib/supabase";
import {
  detectCommunitySpam,
  formatRelativeTurkishTime,
  isHoneypotTriggered,
  sanitizeCommunityText,
} from "@/lib/community-utils";
import type { DiscussionComment } from "@/types/content";

type DbRow = Record<string, unknown>;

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

function mapCommentRow(row: DbRow): DiscussionComment {
  const likes =
    typeof row.likes_count === "number" && Number.isFinite(row.likes_count)
      ? row.likes_count
      : 0;
  return {
    id: String(row.id ?? ""),
    author:
      typeof row.author_name === "string" && row.author_name.trim()
        ? row.author_name.trim()
        : "Kulüp Okuru",
    role:
      typeof row.author_role === "string" && row.author_role.trim()
        ? row.author_role.trim()
        : "SüperZeka Üyesi",
    content: typeof row.body === "string" ? row.body : "",
    timestamp: formatRelativeTurkishTime(row.created_at),
    upvotes: likes,
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = sanitizeCommunityText(searchParams.get("slug"), 180);

  if (!slug || slug.length < 2) {
    return NextResponse.json(
      { status: "error", message: "Geçerli bir makale slug parametresi gerekli.", comments: [] },
      { status: 400 }
    );
  }

  const clients = await getOrderedClients();
  if (clients.length === 0) {
    return NextResponse.json(
      { status: "fallback", comments: [] },
      { status: 200 }
    );
  }

  for (const { label, client } of clients) {
    try {
      const { data, error } = await client
        .from("article_comments")
        .select("id, article_slug, author_name, author_role, body, likes_count, created_at")
        .eq("article_slug", slug)
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        console.error(`[/api/comments] GET (${label}) hatası:`, {
          code: error.code,
          message: error.message,
        });
        continue;
      }

      const comments = ((data ?? []) as DbRow[]).map(mapCommentRow);
      return NextResponse.json(
        { status: "success", comments },
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        }
      );
    } catch (err) {
      console.error(`[/api/comments] GET (${label}) beklenmeyen hata:`, err);
    }
  }

  return NextResponse.json(
    { status: "fallback", comments: [] },
    { status: 200 }
  );
}

interface CreateCommentPayload {
  slug?: unknown;
  article_slug?: unknown;
  authorName?: unknown;
  author_name?: unknown;
  author?: unknown;
  authorRole?: unknown;
  author_role?: unknown;
  role?: unknown;
  body?: unknown;
  content?: unknown;
  website?: unknown;
}

export async function POST(request: Request) {
  let payload: CreateCommentPayload;
  try {
    payload = (await request.json()) as CreateCommentPayload;
  } catch {
    return NextResponse.json(
      { status: "error", message: "Geçersiz istek biçimi." },
      { status: 400 }
    );
  }

  // Honeypot kontrolü: bot ise veritabanına yazmadan sessizce başarılı dön
  if (isHoneypotTriggered(payload.website)) {
    return NextResponse.json(
      {
        status: "success",
        comment: {
          id: `ignored-${Date.now()}`,
          author: "Kulüp Okuru",
          role: "SüperZeka Üyesi",
          content: "",
          timestamp: "Az önce",
          upvotes: 0,
        } satisfies DiscussionComment,
      },
      { status: 201 }
    );
  }

  const articleSlug = sanitizeCommunityText(
    payload.slug ?? payload.article_slug,
    180
  );
  const rawAuthor = sanitizeCommunityText(
    payload.authorName ?? payload.author_name ?? payload.author,
    60
  );
  const authorName = rawAuthor.length >= 2 ? rawAuthor : "Kulüp Okuru";
  const authorRole =
    sanitizeCommunityText(
      payload.authorRole ?? payload.author_role ?? payload.role,
      60
    ) || "SüperZeka Üyesi";
  const body = sanitizeCommunityText(payload.body ?? payload.content, 1500, true);

  if (!articleSlug || articleSlug.length < 2) {
    return NextResponse.json(
      { status: "error", message: "Yorumun bağlı olduğu içerik bulunamadı." },
      { status: 400 }
    );
  }

  if (body.length < 3) {
    return NextResponse.json(
      { status: "error", message: "Lütfen en az 3 karakterlik bir yorum yazın." },
      { status: 400 }
    );
  }

  const spamReason = detectCommunitySpam(`${authorName} ${authorRole} ${body}`);
  if (spamReason) {
    return NextResponse.json(
      { status: "error", message: spamReason },
      { status: 400 }
    );
  }

  const clients = await getOrderedClients();
  if (clients.length === 0) {
    return NextResponse.json(
      {
        status: "fallback",
        message: "Yorum eklendi (önizleme modu).",
        comment: {
          id: `preview-${Date.now()}`,
          author: authorName,
          role: authorRole,
          content: body,
          timestamp: "Az önce",
          upvotes: 0,
        } satisfies DiscussionComment,
      },
      { status: 201 }
    );
  }

  const commentId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const insertRow = {
    id: commentId,
    article_slug: articleSlug,
    author_name: authorName,
    author_role: authorRole,
    body,
    likes_count: 0,
    status: "published",
  };

  let lastErrorCode = "DB_INSERT_FAILED";

  for (const { label, client } of clients) {
    try {
      const { error } = await client
        .from("article_comments")
        .insert(insertRow);

      if (!error) {
        return NextResponse.json(
          {
            status: "success",
            message: "Yorumun yayınlandı.",
            comment: mapCommentRow({
              ...insertRow,
              created_at: createdAt,
            }),
          },
          { status: 201 }
        );
      }

      lastErrorCode = error.code || "DB_INSERT_ERROR";
      console.error(`[/api/comments] POST (${label}) Supabase insert hatası:`, {
        code: error.code,
        message: error.message,
        details: error.details,
      });
    } catch (err) {
      lastErrorCode = "UNEXPECTED_EXCEPTION";
      console.error(`[/api/comments] POST (${label}) beklenmeyen hata:`, err);
    }
  }

  return NextResponse.json(
    {
      status: "error",
      errorCode: lastErrorCode,
      message: "Yorum kaydedilemedi. Lütfen biraz sonra tekrar deneyin.",
    },
    { status: 500 }
  );
}
