import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { safeAdminInsert, safeAdminUpdate } from "@/lib/admin-db";
import { ALL_DESK_LABELS, BEAT_DESCRIPTORS, normalizeBeatKey } from "@/lib/editorial-desks";

const VALID_DESKS = ALL_DESK_LABELS;

function normalizeSourceRow(raw: Record<string, unknown>) {
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? "İsimsiz Kaynak"),
    url: String(raw.url ?? raw.feed_url ?? ""),
    desk: String(raw.desk ?? raw.category ?? "Modeller & Kod"),
    source_type: String(raw.source_type ?? raw.type ?? "rss"),
    is_active: raw.is_active !== false,
    created_at: typeof raw.created_at === "string" ? raw.created_at : null,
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
        sources: [],
      },
      { status: 503 }
    );
  }

  try {
    const { data, error } = await supabase
      .from("sources")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      console.error("[/api/admin/sources GET] Supabase hatası:", error);
      return NextResponse.json(
        { error: error.message || "Kaynaklar yüklenemedi.", sources: [] },
        { status: 500 }
      );
    }

    const sources = ((data ?? []) as Record<string, unknown>[]).map(normalizeSourceRow);
    return NextResponse.json({ sources });
  } catch (err) {
    console.error("[/api/admin/sources GET] Beklenmeyen hata:", err);
    return NextResponse.json(
      { error: "Kaynaklar alınırken beklenmeyen hata oluştu.", sources: [] },
      { status: 500 }
    );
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

  let body: {
    name?: unknown;
    url?: unknown;
    desk?: unknown;
    source_type?: unknown;
    is_active?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const url = typeof body.url === "string" ? body.url.trim() : "";
  const rawDesk = typeof body.desk === "string" ? body.desk.trim() : "";
  const beat = normalizeBeatKey(rawDesk);
  const desk = (VALID_DESKS as readonly string[]).includes(rawDesk)
    ? rawDesk
    : BEAT_DESCRIPTORS[beat].deskLabel;
  const sourceType =
    typeof body.source_type === "string" && body.source_type.trim()
      ? body.source_type.trim()
      : "rss";

  if (!name || !url) {
    return NextResponse.json(
      { error: "Kaynak adı ve URL zorunludur." },
      { status: 400 }
    );
  }

  try {
    const { data, error } = await safeAdminInsert(supabase, "sources", {
      name,
      url,
      feed_url: url,
      beat,
      desk,
      category: desk,
      source_type: sourceType,
      type: sourceType,
      is_active: body.is_active !== false,
    });

    if (error || !data) {
      console.error("[/api/admin/sources POST] Supabase hatası:", error);
      return NextResponse.json(
        {
          error:
            error?.code === "23505"
              ? "Bu URL zaten kaynak listesinde kayıtlı."
              : error?.message || "Kaynak eklenemedi.",
        },
        { status: error?.code === "23505" ? 409 : 500 }
      );
    }

    return NextResponse.json(
      { source: normalizeSourceRow(data as Record<string, unknown>) },
      { status: 201 }
    );
  } catch (err) {
    console.error("[/api/admin/sources POST] Beklenmeyen hata:", err);
    return NextResponse.json(
      { error: "Kaynak eklenirken beklenmeyen hata oluştu." },
      { status: 500 }
    );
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

  let body: {
    id?: unknown;
    name?: unknown;
    url?: unknown;
    desk?: unknown;
    source_type?: unknown;
    is_active?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) {
    return NextResponse.json({ error: "Kaynak ID zorunludur." }, { status: 400 });
  }

  const payload: Record<string, unknown> = {};
  if (typeof body.is_active === "boolean") payload.is_active = body.is_active;
  if (typeof body.name === "string" && body.name.trim()) payload.name = body.name.trim();
  if (typeof body.url === "string" && body.url.trim()) {
    payload.url = body.url.trim();
    payload.feed_url = body.url.trim();
  }
  if (typeof body.desk === "string" && body.desk.trim()) {
    payload.desk = body.desk.trim();
    payload.category = body.desk.trim();
  }
  if (typeof body.source_type === "string" && body.source_type.trim()) {
    payload.source_type = body.source_type.trim();
    payload.type = body.source_type.trim();
  }

  try {
    const { data, error } = await safeAdminUpdate(supabase, "sources", id, payload);

    if (error || !data) {
      console.error("[/api/admin/sources PATCH] Supabase hatası:", error);
      return NextResponse.json(
        { error: error?.message || "Kaynak güncellenemedi." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      source: normalizeSourceRow(data as Record<string, unknown>),
    });
  } catch (err) {
    console.error("[/api/admin/sources PATCH] Beklenmeyen hata:", err);
    return NextResponse.json(
      { error: "Kaynak güncellenirken beklenmeyen hata oluştu." },
      { status: 500 }
    );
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
    return NextResponse.json({ error: "Silinecek kaynak ID zorunludur." }, { status: 400 });
  }

  try {
    const { error } = await supabase.from("sources").delete().eq("id", id);

    if (error) {
      console.error("[/api/admin/sources DELETE] Supabase hatası:", error);
      return NextResponse.json(
        { error: error.message || "Kaynak silinemedi." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("[/api/admin/sources DELETE] Beklenmeyen hata:", err);
    return NextResponse.json(
      { error: "Kaynak silinirken beklenmeyen hata oluştu." },
      { status: 500 }
    );
  }
}
