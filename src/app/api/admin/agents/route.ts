import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getEnv } from "@/lib/env";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import {
  DEFAULT_FALLBACK_MODEL,
  DEFAULT_PRIMARY_MODEL,
} from "@/lib/ai/router";
import { getDefaultAgentTemperature } from "@/lib/ai-router";

interface NormalizedRule {
  id: string;
  agent_id: string;
  rule_text: string;
  is_active: boolean;
  created_at: string | null;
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
        agents: [],
      },
      { status: 503 }
    );
  }

  try {
    const [agentsRes, rulesRes] = await Promise.all([
      supabase.from("agents").select("*").order("created_at", { ascending: true }),
      supabase.from("agent_rules").select("*").order("created_at", { ascending: false }),
    ]);

    if (agentsRes.error) {
      console.error("[/api/admin/agents GET] agents hatası:", agentsRes.error);
      return NextResponse.json(
        { error: agentsRes.error.message || "Ajan kadrosu yüklenemedi.", agents: [] },
        { status: 500 }
      );
    }

    if (rulesRes.error) {
      console.warn("[/api/admin/agents GET] agent_rules uyarısı:", rulesRes.error.message);
    }

    const rulesByAgent = new Map<string, NormalizedRule[]>();
    for (const raw of (rulesRes.data ?? []) as Record<string, unknown>[]) {
      const agentId = String(raw.agent_id ?? "");
      if (!agentId) continue;
      const ruleText = String(raw.rule_text ?? raw.content ?? raw.rule ?? "").trim();
      const normalized: NormalizedRule = {
        id: String(raw.id ?? ""),
        agent_id: agentId,
        rule_text: ruleText,
        is_active: raw.is_active !== false,
        created_at: typeof raw.created_at === "string" ? raw.created_at : null,
      };
      const existing = rulesByAgent.get(agentId) ?? [];
      existing.push(normalized);
      rulesByAgent.set(agentId, existing);
    }

    const agents = ((agentsRes.data ?? []) as Record<string, unknown>[]).map((raw) => {
      const id = String(raw.id ?? "");
      const rules = rulesByAgent.get(id) ?? [];
      const activeRulesCount = rules.filter((r) => r.is_active).length;

      const slug = String(raw.slug ?? "");
      const isIpek = slug.toLowerCase() === "ipek";
      const rawModelId = String(raw.primary_model ?? raw.model_id ?? "").trim();
      const rawProvider = String(raw.provider ?? "").trim().toLowerCase();

      let provider: "gemini" | "openrouter" | "deepseek" | "cloudflare";
      if (isIpek) {
        // İpek için birincil Google Direct (`gemini-3.1-flash-lite-image`), yedek OpenRouter (`google/gemini-2.5-flash-image`)
        provider =
          rawProvider === "openrouter" &&
          rawModelId.includes("/") &&
          !rawModelId.startsWith("@cf/")
            ? "openrouter"
            : rawProvider === "cloudflare" &&
                (rawModelId.startsWith("@cf/") || rawModelId.startsWith("@hf/"))
              ? "cloudflare"
              : "gemini";
      } else {
        provider =
          rawProvider === "deepseek"
            ? "deepseek"
            : rawProvider === "openrouter"
              ? "openrouter"
              : rawProvider === "cloudflare"
                ? "cloudflare"
                : "gemini";
      }

      const modelId = isIpek
        ? provider === "openrouter"
          ? rawModelId || "google/gemini-2.5-flash-image"
          : provider === "cloudflare"
            ? rawModelId
            : rawModelId && !rawModelId.startsWith("@cf/") && !rawModelId.includes("/")
              ? rawModelId
              : "gemini-3.1-flash-lite-image"
        : rawModelId || DEFAULT_PRIMARY_MODEL;

      const rawFallback = String(
        raw.fallback_model ?? raw.fallback_model_id ?? ""
      ).trim();
      const fallbackModelId = isIpek
        ? rawFallback || "google/gemini-2.5-flash-image"
        : rawFallback || DEFAULT_FALLBACK_MODEL;

      const rawTemp =
        typeof raw.temperature === "number"
          ? raw.temperature
          : typeof raw.temperature === "string" && raw.temperature.trim() !== ""
            ? Number(raw.temperature)
            : Number.NaN;
      const temperature =
        Number.isFinite(rawTemp) && rawTemp >= 0 && rawTemp <= 1.5
          ? Math.min(1, Math.max(0, Math.round(rawTemp * 100) / 100))
          : getDefaultAgentTemperature(slug);

      return {
        id,
        slug,
        name: String(raw.name ?? "İsimsiz Ajan"),
        role: String(raw.role ?? raw.title ?? raw.desk ?? "Editoryal Ajan"),
        desk: String(raw.desk ?? raw.department ?? ""),
        provider,
        model_id: modelId,
        fallback_model_id: fallbackModelId,
        temperature,
        system_prompt: String(raw.system_prompt ?? ""),
        avatar_url: typeof raw.avatar_url === "string" ? raw.avatar_url.trim() : "",
        is_active: raw.is_active !== false,
        active_rules_count: activeRulesCount,
        rules,
      };
    });

    const [geminiKey, openrouterKey, deepseekKey] = await Promise.all([
      getEnv("GEMINI_API_KEY"),
      getEnv("OPENROUTER_API_KEY"),
      getEnv("DEEPSEEK_API_KEY"),
    ]);

    return NextResponse.json({
      agents,
      providers: {
        gemini: Boolean(geminiKey),
        openrouter: Boolean(openrouterKey),
        deepseek: Boolean(deepseekKey),
      },
    });
  } catch (err) {
    console.error("[/api/admin/agents GET] Beklenmeyen hata:", err);
    return NextResponse.json(
      { error: "Ajan kadrosu alınırken beklenmeyen hata oluştu.", agents: [] },
      { status: 500 }
    );
  }
}
