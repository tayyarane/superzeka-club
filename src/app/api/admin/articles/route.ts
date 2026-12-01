import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { safeAdminInsert, safeAdminUpdate } from "@/lib/admin-db";
import { slugifyTr } from "@/lib/slugify";

type ArticleInput = {
  id?: string;
  title?: string;
  slug?: string;
  section?: string;
  audience?: string;
  category?: string;
  summary?: string;
  content?: string;
  technical_content?: string;
  source_name?: string;
  source_url?: string;
  cover_image?: string;
  status?: string;
};

function mapAudienceBadge(audience: string): string {
  switch (audience) {
    case "genc":
      return "Genç Üretici Masası";
    case "teknik":
      return "Derin Teknik";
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
  const summary = typeof body.summary === "string" ? body.summary.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";
  const technicalContent =
    typeof body.technical_content === "string" ? body.technical_content.trim() : "";
  const sourceName =
    typeof body.source_name === "string" ? body.source_name.trim() : "";
  const sourceUrl =
    typeof body.source_url === "string" ? body.source_url.trim() : "";
  const coverImage =
    typeof body.cover_image === "string" ? body.cover_image.trim() : "";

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
    content,
    simple_content: content,
    technical_content: technicalContent || null,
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
      xSummary: summary || title,
    },
    simple: {
      tldr: summary || title,
      dailyImpact:
        summary || "Günlük yaşam ve üretim akışına doğrudan katkı sunan güncel gelişme.",
      paragraphs: paragraphs.length > 0 ? paragraphs : [summary || title],
      tryIn30Seconds: {
        title: "30 Saniyede Nasıl Denersin?",
        steps: [
          "İlgili aracı veya modeli aç.",
          "Yazıdaki yaklaşımı kendi senaryona uygula.",
          "Sonucu not alıp ekibinle paylaş.",
        ],
      },
      keyTakeaways: [
        summary || title,
        `Hedef kitle: ${mapAudienceBadge(audience)}`,
      ],
    },
    technical: {
      executiveSummary: technicalContent || summary || title,
      architectureNotes: technicalContent
        ? technicalContent
            .split(/\n+/)
            .map((line) => line.trim())
            .filter(Boolean)
        : [summary || "Teknik değerlendirme notları eklenecek."],
      specs: [
        { label: "Bölüm", value: section === "atolye" ? "Atölye" : "Nabız" },
        { label: "Hedef Kitle", value: mapAudienceBadge(audience) },
        ...(sourceName ? [{ label: "Kaynak", value: sourceName }] : []),
      ],
      costAndApiAnalysis:
        "Maliyet ve performans profili kullanım senaryosuna göre optimize edilebilir.",
      codeOrPromptExample: {
        label: sourceUrl ? `Kaynak Referansı (${sourceName || "Bağlantı"})` : "Editör Notu",
        language: "text",
        snippet: sourceUrl || summary || title,
      },
      builderVerdict: "Kısa bir prototiple kendi iş akışınızda doğrulayıp ölçekleyin.",
    },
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

  // Sadece durum geçişi mi yoksa tam güncelleme mi?
  const isStatusOnlyToggle =
    typeof body.status === "string" &&
    body.title === undefined &&
    body.content === undefined &&
    body.summary === undefined;

  let updatePayload: Record<string, unknown>;
  if (isStatusOnlyToggle) {
    const nextStatus = body.status === "published" ? "published" : "draft";
    updatePayload = {
      status: nextStatus,
      ...(nextStatus === "published" ? { published_at: new Date().toISOString() } : {}),
    };
  } else {
    if (!body.title || !body.title.trim()) {
      return NextResponse.json({ error: "Başlık boş bırakılamaz." }, { status: 400 });
    }
    updatePayload = buildArticleDbPayload(body, false);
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

    revalidatePath("/", "layout");
    return NextResponse.json({ article: data });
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
