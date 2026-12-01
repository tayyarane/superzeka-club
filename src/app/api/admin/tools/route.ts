import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { safeAdminInsert, safeAdminUpdate } from "@/lib/admin-db";
import { slugifyTr } from "@/lib/slugify";

type ToolInput = {
  id?: string;
  name?: string;
  slug?: string;
  maker?: string;
  tagline?: string;
  description?: string;
  category?: string;
  categories?: string[];
  pricing?: string;
  pricing_detail?: string;
  turkish_score?: number | string;
  turkish_note?: string;
  best_for?: string;
  url?: string;
  status?: string;
  is_open_weights?: boolean;
};

function buildToolDbPayload(body: ToolInput) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const slug =
    typeof body.slug === "string" && body.slug.trim().length > 0
      ? slugifyTr(body.slug)
      : slugifyTr(name);
  const maker =
    typeof body.maker === "string" && body.maker.trim().length > 0
      ? body.maker.trim()
      : "Bağımsız";
  const tagline = typeof body.tagline === "string" ? body.tagline.trim() : "";
  const description =
    typeof body.description === "string" && body.description.trim().length > 0
      ? body.description.trim()
      : tagline;

  const categories =
    Array.isArray(body.categories) && body.categories.length > 0
      ? body.categories
      : typeof body.category === "string" && body.category.trim().length > 0
        ? [body.category.trim()]
        : ["Sohbet"];

  const pricing =
    body.pricing === "Ücretsiz" || body.pricing === "Ücretli"
      ? body.pricing
      : "Freemium";

  const rawScore = Number(body.turkish_score);
  const turkish_score = Number.isFinite(rawScore)
    ? Math.min(10, Math.max(1, Math.round(rawScore * 10) / 10))
    : 8.5;

  const url =
    typeof body.url === "string" && body.url.trim().length > 0
      ? body.url.trim()
      : "https://superzeka.club";

  const status = body.status === "published" ? "published" : "draft";

  return {
    name,
    slug: slug || `arac-${Date.now()}`,
    maker,
    tagline: tagline || description,
    description,
    category: categories[0],
    categories,
    pricing,
    pricing_detail:
      typeof body.pricing_detail === "string" && body.pricing_detail.trim().length > 0
        ? body.pricing_detail.trim()
        : pricing,
    turkish_score,
    turkish_note:
      typeof body.turkish_note === "string" && body.turkish_note.trim().length > 0
        ? body.turkish_note.trim()
        : `Türkçe değerlendirme puanı: ${turkish_score}/10.`,
    best_for:
      typeof body.best_for === "string" && body.best_for.trim().length > 0
        ? body.best_for.trim()
        : categories.join(", "),
    url,
    status,
    is_open_weights: Boolean(body.is_open_weights),
    updated_at: new Date().toISOString(),
  };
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
        tools: [],
      },
      { status: 503 }
    );
  }

  try {
    const { data, error } = await supabase
      .from("tools")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      console.error("[/api/admin/tools GET] Supabase hatası:", error);
      return NextResponse.json(
        { error: error.message || "Araçlar yüklenemedi." },
        { status: 500 }
      );
    }

    return NextResponse.json({ tools: data ?? [] });
  } catch (err) {
    console.error("[/api/admin/tools GET] Beklenmeyen hata:", err);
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

  let body: ToolInput;
  try {
    body = (await request.json()) as ToolInput;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  if (!body.name || typeof body.name !== "string" || !body.name.trim()) {
    return NextResponse.json({ error: "Araç adı zorunludur." }, { status: 400 });
  }

  const payload = buildToolDbPayload(body);

  try {
    const { data, error } = await safeAdminInsert(supabase, "tools", payload);

    if (error) {
      console.error("[/api/admin/tools POST] Supabase hatası:", error);
      const isDuplicate = error.code === "23505";
      return NextResponse.json(
        {
          error: isDuplicate
            ? "Bu slug ile kayıtlı başka bir araç zaten var."
            : error.message || "Araç kaydedilemedi.",
        },
        { status: isDuplicate ? 409 : 500 }
      );
    }

    revalidatePath("/", "layout");
    return NextResponse.json({ tool: data }, { status: 201 });
  } catch (err) {
    console.error("[/api/admin/tools POST] Beklenmeyen hata:", err);
    return NextResponse.json({ error: "Araç eklenirken hata oluştu." }, { status: 500 });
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

  let body: ToolInput;
  try {
    body = (await request.json()) as ToolInput;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) {
    return NextResponse.json({ error: "Güncellenecek araç ID'si zorunludur." }, { status: 400 });
  }

  const isStatusOnly =
    typeof body.status === "string" && body.name === undefined && body.tagline === undefined;

  let updatePayload: Record<string, unknown>;
  if (isStatusOnly) {
    updatePayload = {
      status: body.status === "published" ? "published" : "draft",
      updated_at: new Date().toISOString(),
    };
  } else {
    if (!body.name || !body.name.trim()) {
      return NextResponse.json({ error: "Araç adı boş bırakılamaz." }, { status: 400 });
    }
    updatePayload = buildToolDbPayload(body);
  }

  try {
    const { data, error } = await safeAdminUpdate(supabase, "tools", id, updatePayload);

    if (error) {
      console.error("[/api/admin/tools PATCH] Supabase hatası:", error);
      return NextResponse.json(
        { error: error.message || "Araç güncellenemedi." },
        { status: error.code === "23505" ? 409 : 500 }
      );
    }

    revalidatePath("/", "layout");
    return NextResponse.json({ tool: data });
  } catch (err) {
    console.error("[/api/admin/tools PATCH] Beklenmeyen hata:", err);
    return NextResponse.json({ error: "Araç güncellenirken hata oluştu." }, { status: 500 });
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
    return NextResponse.json({ error: "Silinecek araç ID'si zorunludur." }, { status: 400 });
  }

  try {
    const { error } = await supabase.from("tools").delete().eq("id", id);

    if (error) {
      console.error("[/api/admin/tools DELETE] Supabase hatası:", error);
      return NextResponse.json(
        { error: error.message || "Araç silinemedi." },
        { status: 500 }
      );
    }

    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("[/api/admin/tools DELETE] Beklenmeyen hata:", err);
    return NextResponse.json({ error: "Araç silinirken hata oluştu." }, { status: 500 });
  }
}
