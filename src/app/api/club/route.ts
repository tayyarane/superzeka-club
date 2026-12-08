import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getSupabaseClient } from "@/lib/supabase";
import {
  detectCommunitySpam,
  formatRelativeTurkishTime,
  isHoneypotTriggered,
  isValidUuid,
  sanitizeCommunityText,
} from "@/lib/community-utils";
import { moderateCommunitySubmission } from "@/lib/community-moderator";
import { clubPrompts as fallbackPrompts, showcaseItems as fallbackShowcase } from "@/data/kulup";
import type { ClubPrompt, ShowcaseItem } from "@/types/content";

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

const VALID_PROMPT_CATEGORIES: ClubPrompt["category"][] = [
  "Günlük Hayat",
  "Yazılım",
  "Öğrenme",
  "İçerik",
  "İş & Analiz",
];

function resolvePromptCategory(raw: unknown): ClubPrompt["category"] {
  if (typeof raw === "string") {
    const trimmed = raw.trim() as ClubPrompt["category"];
    if (VALID_PROMPT_CATEGORIES.includes(trimmed)) return trimmed;
  }
  return "Günlük Hayat";
}

function mapRowToClubPrompt(row: DbRow, index: number): ClubPrompt {
  const likes =
    typeof row.likes_count === "number" && Number.isFinite(row.likes_count)
      ? row.likes_count
      : 0;
  return {
    id: String(row.id ?? `club-prompt-${index}`),
    title: String(row.title ?? ""),
    category: resolvePromptCategory(row.category),
    author:
      typeof row.author_name === "string" && row.author_name.trim()
        ? row.author_name.trim()
        : "Kulüp Üyesi",
    authorRole:
      typeof row.author_role === "string" && row.author_role.trim()
        ? row.author_role.trim()
        : "Topluluk Katkısı",
    description: String(row.summary ?? ""),
    promptText: String(row.prompt_text ?? ""),
    recommendedModel:
      typeof row.tool_used === "string" && row.tool_used.trim()
        ? row.tool_used.trim()
        : "Claude / Gemini / ChatGPT",
    saves: likes,
    isPromptOfTheDay: index === 0 && likes >= 300,
    createdAt: formatRelativeTurkishTime(row.created_at),
  };
}

function mapRowToShowcaseItem(row: DbRow, index: number): ShowcaseItem {
  const likes =
    typeof row.likes_count === "number" && Number.isFinite(row.likes_count)
      ? row.likes_count
      : 0;
  const rawTools =
    typeof row.tool_used === "string" && row.tool_used.trim()
      ? row.tool_used
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      : ["AI Aracı"];
  return {
    id: String(row.id ?? `club-show-${index}`),
    title: String(row.title ?? ""),
    makerName:
      typeof row.author_name === "string" && row.author_name.trim()
        ? row.author_name.trim()
        : "Kulüp Üreticisi",
    makerTag:
      typeof row.author_role === "string" && row.author_role.trim()
        ? row.author_role.trim()
        : "Topluluk Üyesi",
    summary: String(row.summary ?? ""),
    stack: rawTools,
    buildTime: "Canlı Katkı",
    upvotes: likes,
    demoLabel:
      typeof row.category === "string" && row.category.trim()
        ? row.category.trim()
        : "Topluluk Vitrini",
    createdAt: formatRelativeTurkishTime(row.created_at),
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const typeFilter = searchParams.get("type");

  const clients = await getOrderedClients();
  if (clients.length === 0) {
    return NextResponse.json(
      {
        status: "fallback",
        prompts: typeFilter === "showcase" ? [] : fallbackPrompts,
        showcase: typeFilter === "prompt" ? [] : fallbackShowcase,
      },
      { status: 200 }
    );
  }

  for (const { label, client } of clients) {
    try {
      let query = client
        .from("club_entries")
        .select(
          "id, entry_type, title, summary, prompt_text, tool_used, category, author_name, author_role, likes_count, created_at"
        )
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(120);

      if (typeFilter === "showcase" || typeFilter === "prompt") {
        query = query.eq("entry_type", typeFilter);
      }

      const { data, error } = await query;

      if (error) {
        console.error(`[/api/club] GET (${label}) hatası:`, {
          code: error.code,
          message: error.message,
        });
        continue;
      }

      if (data && data.length > 0) {
        const rows = data as DbRow[];
        const promptRows = rows.filter((r) => r.entry_type === "prompt");
        const showcaseRows = rows.filter((r) => r.entry_type === "showcase");

        return NextResponse.json(
          {
            status: "success",
            prompts: promptRows.map(mapRowToClubPrompt),
            showcase: showcaseRows.map(mapRowToShowcaseItem),
          },
          {
            status: 200,
            headers: { "Cache-Control": "no-store" },
          }
        );
      }
    } catch (err) {
      console.error(`[/api/club] GET (${label}) beklenmeyen hata:`, err);
    }
  }

  return NextResponse.json(
    {
      status: "fallback",
      prompts: typeFilter === "showcase" ? [] : fallbackPrompts,
      showcase: typeFilter === "prompt" ? [] : fallbackShowcase,
    },
    { status: 200 }
  );
}

interface ClubPostPayload {
  action?: unknown;
  id?: unknown;
  entry_type?: unknown;
  entryType?: unknown;
  title?: unknown;
  summary?: unknown;
  description?: unknown;
  prompt_text?: unknown;
  promptText?: unknown;
  tool_used?: unknown;
  toolUsed?: unknown;
  category?: unknown;
  author_name?: unknown;
  authorName?: unknown;
  author?: unknown;
  author_role?: unknown;
  authorRole?: unknown;
  website?: unknown;
}

export async function POST(request: Request) {
  let payload: ClubPostPayload;
  try {
    payload = (await request.json()) as ClubPostPayload;
  } catch {
    return NextResponse.json(
      { status: "error", message: "Geçersiz istek biçimi." },
      { status: 400 }
    );
  }

  // 1) Beğeni / Destekleme işlemi
  if (payload.action === "like") {
    if (!isValidUuid(payload.id)) {
      return NextResponse.json(
        { status: "error", message: "Geçerli bir paylaşım kimliği gerekli." },
        { status: 400 }
      );
    }

    const entryId = payload.id.trim();
    const clients = await getOrderedClients();
    if (clients.length === 0) {
      return NextResponse.json({ status: "fallback", id: entryId }, { status: 200 });
    }

    let lastErrorCode = "LIKE_UPDATE_FAILED";
    let notFoundSeen = false;

    for (const { label, client } of clients) {
      try {
        const { data: rpcCount, error: rpcError } = await client.rpc(
          "increment_club_entry_likes",
          { target_id: entryId }
        );

        if (!rpcError && typeof rpcCount === "number") {
          return NextResponse.json(
            { status: "success", id: entryId, likesCount: rpcCount },
            { status: 200 }
          );
        }

        if (rpcError) {
          lastErrorCode = rpcError.code || "RPC_LIKE_ERROR";
          console.warn(`[/api/club] like RPC (${label}) uyarısı:`, {
            code: rpcError.code,
            message: rpcError.message,
          });
        }

        const { data: row, error: readErr } = await client
          .from("club_entries")
          .select("likes_count")
          .eq("id", entryId)
          .eq("status", "published")
          .maybeSingle();

        if (readErr) {
          lastErrorCode = readErr.code || "DB_READ_ERROR";
          continue;
        }

        if (!row) {
          notFoundSeen = true;
          continue;
        }

        const nextLikes =
          (typeof (row as { likes_count?: unknown }).likes_count === "number"
            ? (row as { likes_count: number }).likes_count
            : 0) + 1;

        const { error: updateErr } = await client
          .from("club_entries")
          .update({ likes_count: nextLikes })
          .eq("id", entryId);

        if (!updateErr) {
          return NextResponse.json(
            { status: "success", id: entryId, likesCount: nextLikes },
            { status: 200 }
          );
        }

        lastErrorCode = updateErr.code || "DB_UPDATE_ERROR";
        console.error(`[/api/club] like update (${label}) hatası:`, {
          code: updateErr.code,
          message: updateErr.message,
        });
      } catch (err) {
        lastErrorCode = "UNEXPECTED_EXCEPTION";
        console.error(`[/api/club] like (${label}) beklenmeyen hata:`, err);
      }
    }

    if (notFoundSeen && lastErrorCode === "LIKE_UPDATE_FAILED") {
      return NextResponse.json(
        { status: "error", errorCode: "NOT_FOUND", message: "Paylaşım bulunamadı." },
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

  // 2) Honeypot kontrolü
  if (isHoneypotTriggered(payload.website)) {
    return NextResponse.json(
      { status: "success", message: "Paylaşımın eklendi." },
      { status: 201 }
    );
  }

  // 3) Yeni Vitrin veya Türkçe Prompt oluşturma
  const rawType = payload.entry_type ?? payload.entryType;
  const entryType: "showcase" | "prompt" =
    rawType === "showcase" ? "showcase" : "prompt";

  const title = sanitizeCommunityText(payload.title, 140);
  const summary = sanitizeCommunityText(
    payload.summary ?? payload.description,
    1200,
    true
  );
  const promptText =
    entryType === "prompt"
      ? sanitizeCommunityText(payload.prompt_text ?? payload.promptText, 3000, true)
      : null;
  const toolUsed =
    sanitizeCommunityText(payload.tool_used ?? payload.toolUsed, 120) ||
    (entryType === "prompt" ? "Claude / Gemini / ChatGPT" : "Next.js, AI API");
  const category =
    entryType === "prompt"
      ? resolvePromptCategory(payload.category)
      : sanitizeCommunityText(payload.category, 60) || "Topluluk Vitrini";
  const rawAuthor = sanitizeCommunityText(
    payload.author_name ?? payload.authorName ?? payload.author,
    60
  );
  const authorName =
    rawAuthor.length >= 2
      ? rawAuthor
      : entryType === "prompt"
        ? "Kulüp Üyesi"
        : "Kulüp Üreticisi";
  const authorRole =
    sanitizeCommunityText(payload.author_role ?? payload.authorRole, 60) ||
    "Topluluk Üyesi";

  if (title.length < 4) {
    return NextResponse.json(
      { status: "error", message: "Lütfen en az 4 karakterlik bir başlık girin." },
      { status: 400 }
    );
  }

  if (summary.length < 10) {
    return NextResponse.json(
      {
        status: "error",
        message: "Lütfen en az 10 karakterlik net bir özet veya açıklama yazın.",
      },
      { status: 400 }
    );
  }

  if (entryType === "prompt" && (!promptText || promptText.length < 10)) {
    return NextResponse.json(
      {
        status: "error",
        message: "Lütfen kopyalanabilir en az 10 karakterlik bir prompt metni yazın.",
      },
      { status: 400 }
    );
  }

  const spamReason = detectCommunitySpam(
    `${title} ${summary} ${promptText ?? ""} ${authorName}`
  );
  if (spamReason) {
    return NextResponse.json(
      { status: "error", message: spamReason },
      { status: 400 }
    );
  }

  const moderation = await moderateCommunitySubmission({
    kind: entryType,
    authorName,
    authorRole,
    title,
    text: [summary, promptText ?? ""].filter(Boolean).join("\n"),
  });
  const resolvedStatus: "published" | "pending" = moderation.decision;

  const clients = await getOrderedClients();
  if (clients.length === 0) {
    if (resolvedStatus === "pending") {
      return NextResponse.json(
        {
          status: "pending",
          entryType,
          message:
            "Paylaşımın alındı ve topluluk moderasyon incelemesine iletildi. Onaylandığında Kulüp vitrininde yayınlanacaktır.",
        },
        { status: 202 }
      );
    }
    const previewRow: DbRow = {
      id: `preview-${entryType}-${Date.now()}`,
      entry_type: entryType,
      title,
      summary,
      prompt_text: promptText,
      tool_used: toolUsed,
      category,
      author_name: authorName,
      author_role: authorRole,
      likes_count: 0,
      created_at: new Date().toISOString(),
    };
    return NextResponse.json(
      {
        status: "fallback",
        entryType,
        prompt: entryType === "prompt" ? mapRowToClubPrompt(previewRow, 1) : undefined,
        showcase: entryType === "showcase" ? mapRowToShowcaseItem(previewRow, 1) : undefined,
      },
      { status: 201 }
    );
  }

  const entryId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const insertRow = {
    id: entryId,
    entry_type: entryType,
    title,
    summary,
    prompt_text: promptText,
    tool_used: toolUsed,
    category,
    author_name: authorName,
    author_role: authorRole,
    likes_count: 0,
    status: resolvedStatus,
  };

  let lastErrorCode = "DB_INSERT_FAILED";

  for (const { label, client } of clients) {
    if (resolvedStatus === "pending" && label !== "service_role") {
      continue;
    }
    try {
      const { error } = await client
        .from("club_entries")
        .insert(insertRow);

      if (!error) {
        if (resolvedStatus === "pending") {
          return NextResponse.json(
            {
              status: "pending",
              entryType,
              message:
                "Paylaşımın alındı ve topluluk moderasyon incelemesine iletildi. Onaylandığında Kulüp vitrininde yayınlanacaktır.",
            },
            { status: 202 }
          );
        }
        const responseRow: DbRow = {
          ...insertRow,
          created_at: createdAt,
        };
        return NextResponse.json(
          {
            status: "success",
            entryType,
            message:
              entryType === "prompt"
                ? "Promptun canlı Kulüp kütüphanesinde yayınlandı."
                : "Projen canlı 'Bugün AI ile Ne Ürettim?' vitrininde yayınlandı.",
            prompt: entryType === "prompt" ? mapRowToClubPrompt(responseRow, 1) : undefined,
            showcase:
              entryType === "showcase" ? mapRowToShowcaseItem(responseRow, 1) : undefined,
          },
          { status: 201 }
        );
      }

      lastErrorCode = error.code || "DB_INSERT_ERROR";
      console.error(`[/api/club] POST (${label}) Supabase insert hatası:`, {
        code: error.code,
        message: error.message,
        details: error.details,
      });
    } catch (err) {
      lastErrorCode = "UNEXPECTED_EXCEPTION";
      console.error(`[/api/club] POST (${label}) beklenmeyen hata:`, err);
    }
  }

  return NextResponse.json(
    {
      status: "error",
      errorCode: lastErrorCode,
      message: "Paylaşım kaydedilemedi. Lütfen biraz sonra tekrar deneyin.",
    },
    { status: 500 }
  );
}
