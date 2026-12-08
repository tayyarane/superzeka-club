import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { safeAdminInsert, safeAdminUpdate } from "@/lib/admin-db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function normalizeRuleRow(raw: Record<string, unknown>) {
  return {
    id: String(raw.id ?? ""),
    agent_id: String(raw.agent_id ?? ""),
    rule_text: String(raw.rule_text ?? raw.content ?? raw.rule ?? "").trim(),
    is_active: raw.is_active !== false,
    created_at: typeof raw.created_at === "string" ? raw.created_at : null,
  };
}

export async function POST(request: Request, context: RouteContext) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const agentId = id?.trim();
  if (!agentId) {
    return NextResponse.json({ error: "Ajan ID zorunludur." }, { status: 400 });
  }

  let body: { rule_text?: unknown; content?: unknown; is_active?: unknown };
  try {
    body = (await request.json()) as {
      rule_text?: unknown;
      content?: unknown;
      is_active?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  const text =
    typeof body.rule_text === "string" && body.rule_text.trim()
      ? body.rule_text.trim()
      : typeof body.content === "string" && body.content.trim()
        ? body.content.trim()
        : "";

  if (!text) {
    return NextResponse.json(
      { error: "Kural metni boş bırakılamaz." },
      { status: 400 }
    );
  }

  try {
    const { data, error } = await safeAdminInsert(supabase, "agent_rules", {
      agent_id: agentId,
      rule_text: text,
      content: text,
      rule: text,
      is_active: body.is_active !== false,
    });

    if (error || !data) {
      console.error(`[/api/admin/agents/${agentId}/rules POST] Supabase hatası:`, error);
      return NextResponse.json(
        { error: error?.message || "Kural eklenemedi." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { rule: normalizeRuleRow(data as Record<string, unknown>) },
      { status: 201 }
    );
  } catch (err) {
    console.error(`[/api/admin/agents/${agentId}/rules POST] Beklenmeyen hata:`, err);
    return NextResponse.json(
      { error: "Kural eklenirken beklenmeyen hata oluştu." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const agentId = id?.trim();
  if (!agentId) {
    return NextResponse.json({ error: "Ajan ID zorunludur." }, { status: 400 });
  }

  let body: { ruleId?: unknown; id?: unknown; is_active?: unknown; rule_text?: unknown };
  try {
    body = (await request.json()) as {
      ruleId?: unknown;
      id?: unknown;
      is_active?: unknown;
      rule_text?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  const ruleId =
    typeof body.ruleId === "string" && body.ruleId.trim()
      ? body.ruleId.trim()
      : typeof body.id === "string"
        ? body.id.trim()
        : "";

  if (!ruleId) {
    return NextResponse.json({ error: "Kural ID zorunludur." }, { status: 400 });
  }

  const payload: Record<string, unknown> = {};
  if (typeof body.is_active === "boolean") {
    payload.is_active = body.is_active;
  }
  if (typeof body.rule_text === "string" && body.rule_text.trim()) {
    const trimmed = body.rule_text.trim();
    payload.rule_text = trimmed;
    payload.content = trimmed;
    payload.rule = trimmed;
  }

  try {
    // Kapsam kontrolü: yalnızca bu agent_id'ye ait kural güncellenebilir
    const { data: ownedRule } = await supabase
      .from("agent_rules")
      .select("id")
      .eq("id", ruleId)
      .eq("agent_id", agentId)
      .maybeSingle();

    if (!ownedRule) {
      return NextResponse.json(
        { error: "Bu ajana ait böyle bir kural bulunamadı." },
        { status: 404 }
      );
    }

    const { data, error } = await safeAdminUpdate(
      supabase,
      "agent_rules",
      ruleId,
      payload
    );

    if (error || !data) {
      console.error("[/api/admin/agents/[id]/rules PATCH] Supabase hatası:", error);
      return NextResponse.json(
        { error: error?.message || "Kural güncellenemedi." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      rule: normalizeRuleRow(data as Record<string, unknown>),
    });
  } catch (err) {
    console.error("[/api/admin/agents/[id]/rules PATCH] Beklenmeyen hata:", err);
    return NextResponse.json(
      { error: "Kural güncellenirken beklenmeyen hata oluştu." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const agentId = id?.trim();
  if (!agentId) {
    return NextResponse.json({ error: "Ajan ID zorunludur." }, { status: 400 });
  }

  const url = new URL(request.url);
  let ruleId =
    url.searchParams.get("ruleId")?.trim() ??
    url.searchParams.get("id")?.trim() ??
    "";

  if (!ruleId) {
    try {
      const body = (await request.json()) as { ruleId?: unknown; id?: unknown };
      if (typeof body.ruleId === "string") ruleId = body.ruleId.trim();
      else if (typeof body.id === "string") ruleId = body.id.trim();
    } catch {
      // ignore empty body
    }
  }

  if (!ruleId) {
    return NextResponse.json({ error: "Silinecek kural ID zorunludur." }, { status: 400 });
  }

  try {
    const { error } = await supabase
      .from("agent_rules")
      .delete()
      .eq("id", ruleId)
      .eq("agent_id", agentId);

    if (error) {
      console.error("[/api/admin/agents/[id]/rules DELETE] Supabase hatası:", error);
      return NextResponse.json(
        { error: error.message || "Kural silinemedi." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, ruleId });
  } catch (err) {
    console.error("[/api/admin/agents/[id]/rules DELETE] Beklenmeyen hata:", err);
    return NextResponse.json(
      { error: "Kural silinirken beklenmeyen hata oluştu." },
      { status: 500 }
    );
  }
}
