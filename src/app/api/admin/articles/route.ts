import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { safeAdminInsert, safeAdminUpdate } from "@/lib/admin-db";
import { publishArticleToX } from "@/lib/x-client";
import { slugifyTr } from "@/lib/slugify";
import {
  inferCodeLanguage,
  sanitizeCodeSnippet,
  stripSurroundingQuotes,
} from "@/lib/editorial-desks";

type ArticleInput = {
  id?: string;
  title?: string;
  slug?: string;
  section?: string;
  audience?: string;
  category?: string;
  summary?: string;
  summary_simple?: string;
  one_liner?: string;
  daily_impact?: string;
  content?: string;
  technical_summary?: string;
  technical_content?: string;
  technical_bullets?: string[];
  code_snippet?: string | null;
  verdict?: string;
  x_summary?: string;
  discussion_prompt?: string;
  tags?: string[];
  source_name?: string;
  source_url?: string;
  cover_image?: string;
  cover_image_url?: string;
  status?: string;
  is_pinned?: boolean;
};

function mapAudienceBadge(audience: string): string {
  switch (audience) {
    case "genc":
      return "Genç Üretici Masası";
    case "teknik":
      return "Derin Analiz";
    default:
      return "Herkes İçin";
  }
}

function buildArticleDbPayload(body: ArticleInput, isCreate: boolean) {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const section = body.section === "atolye" ? "atolye" : "nabiz";
  const audience =
    body.audience === "genc" || body.audience === "teknik"
      ? body.audience
      : "herkes";
  const status = body.status === "published" ? "published" : "draft";
  const summary =
    typeof body.summary_simple === "string" && body.summary_simple.trim()
      ? body.summary_simple.trim()
      : typeof body.summary === "string"
        ? body.summary.trim()
        : "";
  const oneLiner =
    typeof body.one_liner === "string" && body.one_liner.trim()
      ? stripSurroundingQuotes(body.one_liner)
      : "";
  const dailyImpact =
    typeof body.daily_impact === "string" ? body.daily_impact.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";
  const technicalSummary =
    typeof body.technical_summary === "string" ? body.technical_summary.trim() : "";
  const technicalContent =
    typeof body.technical_content === "string" ? body.technical_content.trim() : "";
  const technicalBullets = Array.isArray(body.technical_bullets)
    ? body.technical_bullets
        .filter((b): b is string => typeof b === "string" && b.trim().length > 0)
        .map((b) => b.trim())
        .slice(0, 6)
    : [];
  const codeSnippet = sanitizeCodeSnippet(body.code_snippet);
  const verdict = typeof body.verdict === "string" ? body.verdict.trim() : "";
  const xSummary =
    typeof body.x_summary === "string" && body.x_summary.trim()
      ? stripSurroundingQuotes(body.x_summary)
      : "";
  const discussionPrompt =
    typeof body.discussion_prompt === "string" && body.discussion_prompt.trim()
      ? stripSurroundingQuotes(body.discussion_prompt)
      : "";
  const tags = Array.isArray(body.tags)
    ? body.tags
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .map((t) => t.trim().replace(/^#+/, ""))
        .slice(0, 6)
    : undefined;
  const sourceName =
    typeof body.source_name === "string" ? body.source_name.trim() : "";
  const sourceUrl =
    typeof body.source_url === "string" ? body.source_url.trim() : "";
  const coverImageUrl =
    typeof body.cover_image_url === "string" ? body.cover_image_url.trim() : "";
  const coverImage =
    coverImageUrl ||
    (typeof body.cover_image === "string" ? body.cover_image.trim() : "");

  const slugRaw =
    typeof body.slug === "string" && body.slug.trim().length > 0
      ? slugifyTr(body.slug)
      : slugifyTr(title);

  const category =
    typeof body.category === "string" && body.category.trim().length > 0
      ? body.category.trim()
      : section === "atolye"
        ? audience === "herkes"
          ? "Günlük Hayat"
          : "Üretim Masası"
        : "Modeller";

  const track =
    section === "atolye"
      ? audience === "herkes"
        ? "Günlük Hayat"
        : "Üretim Masası"
      : null;

  const paragraphs = content
    ? content
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
    : summary
      ? [summary]
      : [];

  const sourcesList = sourceName
    ? [sourceUrl ? `${sourceName} (${sourceUrl})` : sourceName]
    : ["SüperZeka Editoryal Masası"];

  const payload: Record<string, unknown> = {
    title,
    slug: slugRaw || `yazi-${Date.now()}`,
    section,
    audience,
    category,
    track,
    audience_badge: mapAudienceBadge(audience),
    summary,
    subtitle: summary,
    summary_simple: summary || null,
    one_liner: oneLiner || null,
    daily_impact: dailyImpact || null,
    content,
    simple_content: content,
    technical_summary: technicalSummary || null,
    technical_content: technicalContent || null,
    technical_bullets: technicalBullets,
    code_snippet: codeSnippet,
    verdict: verdict || null,
    x_summary: xSummary || null,
    discussion_prompt: discussionPrompt || null,
    ...(tags && tags.length > 0 ? { tags } : {}),
    source_name: sourceName || null,
    source_url: sourceUrl || null,
    cover_image: coverImage || "/images/editorial-edge.jpg",
    status,
    agent_meta: {
      compiledBy: sourceName || "SüperZeka Editörü",
      sourceCount: sourcesList.length,
      sources: sourcesList,
      verifiedAt: "Editör Onaylı",
      xHandle: "@superzekaclub",
      xSummary,
    },
    simple: {
      tldr: oneLiner,
      dailyImpact,
      paragraphs: paragraphs.length > 0 ? paragraphs : [summary || title],
      keyTakeaways: [],
    },
    technical: {
      executiveSummary: technicalSummary || technicalContent || "",
      deepAnalysis: technicalContent || "",
      architectureNotes: technicalBullets,
      specs: [],
      costAndApiAnalysis: "",
      codeOrPromptExample: codeSnippet
        ? {
            label: "Kod / API Örneği",
            language: inferCodeLanguage(codeSnippet),
            snippet: codeSnippet,
          }
        : null,
      builderVerdict: verdict,
    },
    ...(discussionPrompt
      ? {
          spark: {
            question: discussionPrompt,
            contextHint: "SüperZeka Ajanı • Sabitlenmiş Tartışma Sorusu",
            promptTag: "KULÜP TARTIŞMASI",
            initialComments: [],
          },
        }
      : {}),
  };

  if (status === "published") {
    payload.published_at = new Date().toISOString();
  } else if (isCreate) {
    payload.published_at = null;
  }

  return payload;
}

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY veya NEXT_PUBLIC_SUPABASE_URL tanımlı değil.",
        articles: [],
      },
      { status: 503 }
    );
  }

  try {
    const { data, error } = await supabase
      .from("articles")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      console.error("[/api/admin/articles GET] Supabase hatası:", error);
      return NextResponse.json(
        { error: error.message || "Yazılar yüklenemedi." },
        { status: 500 }
      );
    }

    return NextResponse.json({ articles: data ?? [] });
  } catch (err) {
    console.error("[/api/admin/articles GET] Beklenmeyen hata:", err);
    return NextResponse.json({ error: "Beklenmeyen sunucu hatası." }, { status: 500 });
  }
}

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

  let body: ArticleInput;
  try {
    body = (await request.json()) as ArticleInput;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
    return NextResponse.json({ error: "Başlık zorunludur." }, { status: 400 });
  }

  const payload = buildArticleDbPayload(body, true);

  try {
    const { data, error } = await safeAdminInsert(supabase, "articles", payload);

    if (error) {
      console.error("[/api/admin/articles POST] Supabase hatası:", error);
      const isDuplicateSlug = error.code === "23505";
      return NextResponse.json(
        {
          error: isDuplicateSlug
            ? "Bu slug ile kayıtlı başka bir yazı zaten var. Lütfen slug değerini değiştirin."
            : error.message || "Yazı kaydedilemedi.",
        },
        { status: isDuplicateSlug ? 409 : 500 }
      );
    }

    revalidatePath("/", "layout");
    return NextResponse.json({ article: data }, { status: 201 });
  } catch (err) {
    console.error("[/api/admin/articles POST] Beklenmeyen hata:", err);
    return NextResponse.json({ error: "Yazı eklenirken hata oluştu." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  let body: ArticleInput;
  try {
    body = (await request.json()) as ArticleInput;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) {
    return NextResponse.json({ error: "Güncellenecek yazı ID'si zorunludur." }, { status: 400 });
  }

  // Sadece sabitleme geçişi mi, durum geçişi mi, yoksa tam güncelleme mi?
  const isPinOnlyToggle =
    typeof body.is_pinned === "boolean" &&
    body.title === undefined &&
    body.content === undefined &&
    body.summary === undefined &&
    body.status === undefined;

  const isStatusOnlyToggle =
    typeof body.status === "string" &&
    body.title === undefined &&
    body.content === undefined &&
    body.summary === undefined;

  let updatePayload: Record<string, unknown>;
  if (isPinOnlyToggle) {
    // Yeni bir yazı sabitlenirken diğer sabit yazıları kaldır (tek net baş manşet)
    if (body.is_pinned === true) {
      await supabase
        .from("articles")
        .update({ is_pinned: false })
        .eq("is_pinned", true)
        .neq("id", id);
    }
    updatePayload = {
      is_pinned: Boolean(body.is_pinned),
    };
  } else if (isStatusOnlyToggle) {
    const nextStatus = body.status === "published" ? "published" : "draft";
    updatePayload = {
      status: nextStatus,
      ...(nextStatus === "published" ? { published_at: new Date().toISOString() } : {}),
    };
  } else {
    if (!body.title || !body.title.trim()) {
      return NextResponse.json({ error: "Başlık boş bırakılamaz." }, { status: 400 });
    }
    const basePayload = buildArticleDbPayload(body, false);

    // Mevcut makalenin rich JSONB ve meta alanlarını koru (çift katman düzenlemede veri kaybını önle)
    const { data: existingRow } = await supabase
      .from("articles")
      .select(
        "agent_meta, simple, technical, published_at, one_liner, daily_impact, technical_summary, technical_content, technical_bullets, code_snippet, verdict, x_summary, discussion_prompt, tags"
      )
      .eq("id", id)
      .maybeSingle();

    const prev =
      existingRow && typeof existingRow === "object"
        ? (existingRow as Record<string, unknown>)
        : null;

    if (prev) {
      const prevMeta =
        prev.agent_meta && typeof prev.agent_meta === "object" && !Array.isArray(prev.agent_meta)
          ? (prev.agent_meta as Record<string, unknown>)
          : {};
      const prevSimple =
        prev.simple && typeof prev.simple === "object" && !Array.isArray(prev.simple)
          ? (prev.simple as Record<string, unknown>)
          : {};
      const prevTech =
        prev.technical && typeof prev.technical === "object" && !Array.isArray(prev.technical)
          ? (prev.technical as Record<string, unknown>)
          : {};

      const nextTechSummary =
        body.technical_summary !== undefined
          ? (basePayload.technical_summary as string | null)
          : (prev.technical_summary as string | null) ?? null;
      const nextTechContent =
        body.technical_content !== undefined
          ? (basePayload.technical_content as string | null)
          : (prev.technical_content as string | null) ?? null;

      updatePayload = {
        ...basePayload,
        one_liner:
          body.one_liner !== undefined ? basePayload.one_liner : prev.one_liner ?? null,
        daily_impact:
          body.daily_impact !== undefined ? basePayload.daily_impact : prev.daily_impact ?? null,
        technical_summary: nextTechSummary,
        technical_content: nextTechContent,
        technical_bullets:
          body.technical_bullets !== undefined
            ? basePayload.technical_bullets
            : prev.technical_bullets ?? [],
        code_snippet:
          body.code_snippet !== undefined ? basePayload.code_snippet : prev.code_snippet ?? null,
        verdict: body.verdict !== undefined ? basePayload.verdict : prev.verdict ?? null,
        x_summary: body.x_summary !== undefined ? basePayload.x_summary : prev.x_summary ?? null,
        discussion_prompt:
          body.discussion_prompt !== undefined
            ? basePayload.discussion_prompt
            : prev.discussion_prompt ?? null,
        ...(body.tags === undefined && prev.tags ? { tags: prev.tags } : {}),
        ...(basePayload.status === "published" && typeof prev.published_at === "string" && prev.published_at
          ? { published_at: prev.published_at }
          : {}),
        agent_meta: {
          ...prevMeta,
          ...(body.x_summary !== undefined && basePayload.x_summary
            ? { xSummary: basePayload.x_summary }
            : {}),
        },
        simple: {
          ...prevSimple,
          ...(body.one_liner !== undefined ? { tldr: basePayload.one_liner ?? "" } : {}),
          ...(body.daily_impact !== undefined
            ? { dailyImpact: basePayload.daily_impact ?? "" }
            : {}),
          paragraphs: ((basePayload.simple as Record<string, unknown>)?.paragraphs ??
            prevSimple.paragraphs ??
            []) as string[],
        },
        technical: {
          ...prevTech,
          executiveSummary: nextTechSummary || (prevTech.executiveSummary as string) || "",
          deepAnalysis: nextTechContent ?? (prevTech.deepAnalysis as string) ?? "",
          ...(body.technical_bullets !== undefined
            ? { architectureNotes: basePayload.technical_bullets }
            : {}),
          ...(body.verdict !== undefined ? { builderVerdict: basePayload.verdict ?? "" } : {}),
        },
      };
    } else {
      updatePayload = basePayload;
    }
  }

  try {
    const { data, error } = await safeAdminUpdate(supabase, "articles", id, updatePayload);

    if (error) {
      console.error("[/api/admin/articles PATCH] Supabase hatası:", error);
      return NextResponse.json(
        { error: error.message || "Yazı güncellenemedi." },
        { status: error.code === "23505" ? 409 : 500 }
      );
    }

    // Non-blocking: Yayınlanan yazı için X otomatik paylaşımı (günde max 3, hata olursa yayını bozma)
    let articleOut = data as Record<string, unknown> | null;
    if (updatePayload.status === "published") {
      try {
        const xRes = await publishArticleToX(supabase, id, { mode: "auto" });
        if (xRes.ok && articleOut) {
          articleOut = {
            ...articleOut,
            x_posted_at: new Date().toISOString(),
            x_tweet_id: xRes.tweetId,
            x_reply_tweet_id: xRes.replyTweetId ?? null,
          };
        } else if (xRes.error && !xRes.skipped) {
          console.warn(
            `[/api/admin/articles PATCH] X otomatik paylaşım uyarısı (${id}):`,
            xRes.error
          );
        }
      } catch (xErr) {
        console.warn(
          `[/api/admin/articles PATCH] X otomatik paylaşım istisnası (${id}):`,
          xErr
        );
      }
    }

    revalidatePath("/", "layout");
    return NextResponse.json({ article: articleOut });
  } catch (err) {
    console.error("[/api/admin/articles PATCH] Beklenmeyen hata:", err);
    return NextResponse.json({ error: "Yazı güncellenirken hata oluştu." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  const url = new URL(request.url);
  let id = url.searchParams.get("id")?.trim() ?? "";

  if (!id) {
    try {
      const body = (await request.json()) as { id?: unknown };
      if (typeof body.id === "string") id = body.id.trim();
    } catch {
      // ignore empty body
    }
  }

  if (!id) {
    return NextResponse.json({ error: "Silinecek yazı ID'si zorunludur." }, { status: 400 });
  }

  try {
    const { error } = await supabase.from("articles").delete().eq("id", id);

    if (error) {
      console.error("[/api/admin/articles DELETE] Supabase hatası:", error);
      return NextResponse.json(
        { error: error.message || "Yazı silinemedi." },
        { status: 500 }
      );
    }

    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("[/api/admin/articles DELETE] Beklenmeyen hata:", err);
    return NextResponse.json({ error: "Yazı silinirken hata oluştu." }, { status: 500 });
  }
}
