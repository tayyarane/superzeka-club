import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

type CommunityTable = "article_comments" | "club_entries";
type CommunityStatus = "published" | "pending" | "hidden";

const VALID_TABLES = new Set<CommunityTable>(["article_comments", "club_entries"]);
const VALID_STATUSES = new Set<CommunityStatus>(["published", "pending", "hidden"]);

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error: "SUPABASE_SERVICE_ROLE_KEY veya NEXT_PUBLIC_SUPABASE_URL tanımlı değil.",
        comments: [],
        clubEntries: [],
        pendingCount: 0,
      },
      { status: 503 }
    );
  }

  try {
    const [commentsRes, clubRes] = await Promise.all([
      supabase
        .from("article_comments")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("club_entries")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200),
    ]);

    if (commentsRes.error && clubRes.error) {
      return NextResponse.json(
        {
          error: commentsRes.error.message || clubRes.error.message,
          comments: [],
          clubEntries: [],
          pendingCount: 0,
        },
        { status: 500 }
      );
    }

    const comments = (commentsRes.data ?? []) as Array<Record<string, unknown>>;
    const clubEntries = (clubRes.data ?? []) as Array<Record<string, unknown>>;

    const pendingCount =
      comments.filter((c) => c.status === "pending").length +
      clubEntries.filter((e) => e.status === "pending").length;

    return NextResponse.json(
      {
        comments,
        clubEntries,
        pendingCount,
        total: comments.length + clubEntries.length,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[/api/admin/community GET] Beklenmeyen hata:", err);
    return NextResponse.json(
      {
        error: "Topluluk kayıtları yüklenemedi.",
        comments: [],
        clubEntries: [],
        pendingCount: 0,
      },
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

  let body: { table?: unknown; id?: unknown; status?: unknown };
  try {
    body = (await request.json()) as { table?: unknown; id?: unknown; status?: unknown };
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const table = typeof body.table === "string" ? (body.table as CommunityTable) : null;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const status = typeof body.status === "string" ? (body.status as CommunityStatus) : null;

  if (!table || !VALID_TABLES.has(table)) {
    return NextResponse.json({ error: "Geçersiz tablo adı." }, { status: 400 });
  }
  if (!id) {
    return NextResponse.json({ error: "Geçerli kayıt kimliği (id) gerekli." }, { status: 400 });
  }
  if (!status || !VALID_STATUSES.has(status)) {
    return NextResponse.json({ error: "Geçersiz durum değeri." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from(table)
    .update({ status })
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, item: data }, { status: 200 });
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

  const { searchParams } = new URL(request.url);
  const table = searchParams.get("table") as CommunityTable | null;
  const id = (searchParams.get("id") ?? "").trim();

  if (!table || !VALID_TABLES.has(table)) {
    return NextResponse.json({ error: "Geçersiz tablo adı." }, { status: 400 });
  }
  if (!id) {
    return NextResponse.json({ error: "Silinecek kayıt kimliği (id) gerekli." }, { status: 400 });
  }

  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id, table }, { status: 200 });
}
