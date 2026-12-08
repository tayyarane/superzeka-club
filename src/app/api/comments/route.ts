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
import { moderateCommunitySubmission } from "@/lib/community-moderator";
import type { DiscussionComment } from "@/types/content";

export const dynamic = "force-dynamic";

type DbRow = Record<string, unknown>;

async function getOrderedClients(): Promise<Array<{ label: string; client: SupabaseClient }>> {
  const [admin, anon] = await Promise.all([
    getSupabaseAdminClient().catch(() => null),
    getSupabaseClient().catch(() => null),
  ]);
  const list: Array<{ label: string; client: SupabaseClient }> = [];
  if (admin) list.push({ label: "service_role", client: admin });
  if (anon) list.push({ label: "anon", client: anon });
  return list;
}

function generateSafeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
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
  let slug = "";
  try {
    const { searchParams } = new URL(request.url);
    slug = sanitizeCommunityText(searchParams.get("slug"), 180);
  } catch {
    return NextResponse.json(
      { status: "error", message: "Geçersiz istek URL'si.", comments: [] },
      { status: 400 }
    );
  }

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
        .select("*")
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

function extractMissingCol(error: { code?: string; message?: string }): string | null {
  const msg = error.message ?? "";
  const pgrst = msg.match(/Could not find the '([^']+)' column/i);
  if (pgrst?.[1]) return pgrst[1];
  const pg = msg.match(/column "([^"]+)" of relation/i);
  if (pg?.[1]) return pg[1];
  return null;
}

export async function POST(request: Request) {
  let errorStage = "parse_body";

  try {
    let rawJson: unknown;
    try {
      rawJson = await request.json();
    } catch {
      return NextResponse.json(
        {
          status: "error",
          errorCode: "INVALID_JSON",
          errorStage: "parse_body",
          message: "Geçersiz istek biçimi.",
        },
        { status: 400 }
      );
    }

    if (!rawJson || typeof rawJson !== "object" || Array.isArray(rawJson)) {
      return NextResponse.json(
        {
          status: "error",
          errorCode: "INVALID_PAYLOAD",
          errorStage: "parse_body",
          message: "Geçersiz yorum verisi.",
        },
        { status: 400 }
      );
    }

    const payload = rawJson as CreateCommentPayload;
    errorStage = "validate_payload";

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
        {
          status: "error",
          errorCode: "MISSING_SLUG",
          errorStage: "validate_payload",
          message: "Yorumun bağlı olduğu içerik bulunamadı.",
        },
        { status: 400 }
      );
    }

    if (body.length < 3) {
      return NextResponse.json(
        {
          status: "error",
          errorCode: "BODY_TOO_SHORT",
          errorStage: "validate_payload",
          message: "Lütfen en az 3 karakterlik bir yorum yazın.",
        },
        { status: 400 }
      );
    }

    const spamReason = detectCommunitySpam(`${authorName} ${authorRole} ${body}`);
    if (spamReason) {
      return NextResponse.json(
        {
          status: "error",
          errorCode: "SPAM_BLOCKED",
          errorStage: "validate_payload",
          message: spamReason,
        },
        { status: 400 }
      );
    }

    errorStage = "moderate_content";
    const moderation = await moderateCommunitySubmission({
      kind: "comment",
      authorName,
      authorRole,
      text: body,
    });
    const resolvedStatus: "published" | "pending" = moderation.decision;

    errorStage = "init_supabase";
    const clients = await getOrderedClients();
    if (clients.length === 0) {
      if (resolvedStatus === "pending") {
        return NextResponse.json(
          {
            status: "pending",
            message:
              "Yorumun alındı ve editoryal incelemeye iletildi. Onaylandığında yayına girecektir.",
          },
          { status: 202 }
        );
      }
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

    const commentId = generateSafeUuid();
    const createdAt = new Date().toISOString();
    const fullRow: Record<string, unknown> = {
      id: commentId,
      article_slug: articleSlug,
      author_name: authorName,
      author_role: authorRole,
      body,
      likes_count: 0,
      status: resolvedStatus,
    };

    let lastErrorCode = "DB_INSERT_FAILED";
    let lastErrorStage = "insert_supabase";

    for (const { label, client } of clients) {
      // pending kayıtları yalnızca service_role ile kaydedilir; anon RLS ile yanlışlıkla yayınlanmaz
      if (resolvedStatus === "pending" && label !== "service_role") {
        continue;
      }
      lastErrorStage = `insert_${label}`;
      errorStage = lastErrorStage;

      // Önce tam satırla dene; eksik kolon (PGRST204/42703) dönerse ilgili alanı ayıklayıp tekrar dene
      const candidate: Record<string, unknown> = { ...fullRow };

      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          const { error } = await client
            .from("article_comments")
            .insert(candidate);

          if (!error) {
            errorStage = "build_response";
            if (resolvedStatus === "pending") {
              return NextResponse.json(
                {
                  status: "pending",
                  message:
                    "Yorumun alındı ve topluluk moderasyon incelemesine iletildi. Onaylandığında tartışma akışında görünecektir.",
                },
                { status: 202 }
              );
            }
            return NextResponse.json(
              {
                status: "success",
                message: "Yorumun yayınlandı.",
                comment: mapCommentRow({
                  ...fullRow,
                  ...candidate,
                  created_at: createdAt,
                }),
              },
              { status: 201 }
            );
          }

          lastErrorCode = error.code || "DB_INSERT_ERROR";
          console.error(`[/api/comments] POST (${label}, attempt=${attempt + 1}) hatası:`, {
            code: error.code,
            message: error.message,
            details: error.details,
          });

          const missingCol = extractMissingCol(error);
          if (missingCol && missingCol in candidate) {
            delete candidate[missingCol];
            continue;
          }

          // Bazı RLS INSERT politikaları istemci tarafından id/likes_count/status gönderimini kısıtlayabilir;
          // minimal çekirdek kolonlarla (Postgres DEFAULT değerleriyle) tek bir yedek deneme yap.
          if (attempt === 0 && ("id" in candidate || "likes_count" in candidate)) {
            delete candidate.id;
            delete candidate.likes_count;
            continue;
          }

          break;
        } catch (err) {
          lastErrorCode = "UNEXPECTED_CLIENT_EXCEPTION";
          console.error(`[/api/comments] POST (${label}) beklenmeyen hata:`, err);
          break;
        }
      }
    }

    return NextResponse.json(
      {
        status: "error",
        errorCode: lastErrorCode,
        errorStage: lastErrorStage,
        message: "Yorum kaydedilemedi. Lütfen biraz sonra tekrar deneyin.",
      },
      { status: 500 }
    );
  } catch (outerErr) {
    console.error(`[/api/comments] POST dış yakalayıcı (${errorStage}):`, outerErr);
    return NextResponse.json(
      {
        status: "error",
        errorCode: "UNEXPECTED_HANDLER_EXCEPTION",
        errorStage,
        message: "Bağlantı hatası oluştu. Lütfen tekrar deneyin.",
      },
      { status: 500 }
    );
  }
}
