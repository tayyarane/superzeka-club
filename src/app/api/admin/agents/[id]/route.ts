import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { safeAdminUpdate } from "@/lib/admin-db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface UpdateAgentBody {
  provider?: unknown;
  model_id?: unknown;
  primary_model?: unknown;
  fallback_model_id?: unknown;
  fallback_model?: unknown;
  temperature?: unknown;
  system_prompt?: unknown;
  avatar_url?: unknown;
  is_active?: unknown;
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

  let body: UpdateAgentBody;
  try {
    body = (await request.json()) as UpdateAgentBody;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  const updatePayload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (
    body.provider === "gemini" ||
    body.provider === "openrouter" ||
    body.provider === "deepseek" ||
    body.provider === "cloudflare"
  ) {
    updatePayload.provider = body.provider;
  }
  const nextPrimary =
    typeof body.primary_model === "string"
      ? body.primary_model
      : typeof body.model_id === "string"
        ? body.model_id
        : undefined;
  if (typeof nextPrimary === "string") {
    const trimmed = nextPrimary.trim();
    updatePayload.model_id = trimmed;
    updatePayload.primary_model = trimmed;
  }

  const nextFallback =
    typeof body.fallback_model === "string"
      ? body.fallback_model
      : typeof body.fallback_model_id === "string"
        ? body.fallback_model_id
        : undefined;
  if (typeof nextFallback === "string") {
    const trimmed = nextFallback.trim() || null;
    updatePayload.fallback_model_id = trimmed;
    updatePayload.fallback_model = trimmed;
  }
  if (typeof body.system_prompt === "string") {
    updatePayload.system_prompt = body.system_prompt;
  }
  if (typeof body.avatar_url === "string") {
    updatePayload.avatar_url = body.avatar_url.trim() || null;
  }
  if (typeof body.is_active === "boolean") {
    updatePayload.is_active = body.is_active;
  }
  if (typeof body.temperature === "number" && Number.isFinite(body.temperature)) {
    updatePayload.temperature = Math.min(
      1,
      Math.max(0, Math.round(body.temperature * 100) / 100)
    );
  } else if (typeof body.temperature === "string" && body.temperature.trim() !== "") {
    const parsedTemp = Number(body.temperature);
    if (Number.isFinite(parsedTemp)) {
      updatePayload.temperature = Math.min(
        1,
        Math.max(0, Math.round(parsedTemp * 100) / 100)
      );
    }
  }

  try {
    const { data, error } = await safeAdminUpdate(
      supabase,
      "agents",
      agentId,
      updatePayload
    );

    if (error) {
      console.error(`[/api/admin/agents/${agentId} PATCH] Supabase hatası:`, error);
      return NextResponse.json(
        { error: error.message || "Ajan güncellenemedi." },
        { status: 500 }
      );
    }

    return NextResponse.json({ agent: data });
  } catch (err) {
    console.error(`[/api/admin/agents/${agentId} PATCH] Beklenmeyen hata:`, err);
    return NextResponse.json(
      { error: "Ajan güncellenirken beklenmeyen hata oluştu." },
      { status: 500 }
    );
  }
}
