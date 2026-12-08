import type { ZodType } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getEnv } from "@/lib/env";

export type AiProvider = "gemini" | "openrouter" | "deepseek";
export type AiTaskTier = "fast" | "reasoning" | "writer";

// ----------------------------------------------------------------------------
// 3 Sağlayıcılı Çapraz-Aile Görev Matrisi (OpenRouter + DeepSeek Direct + Gemini Direct)
// Tüm model slug'ları DB `agents` ve env ile senkron çalışır.
// ----------------------------------------------------------------------------
export const DEFAULT_FAST_PRIMARY = "deepseek-flash";
export const DEFAULT_FAST_FALLBACK_1 = "gemini-3.8-flash";
export const DEFAULT_FAST_FALLBACK_2 = "openai/gpt-4o-mini";

export const DEFAULT_REASONING_PRIMARY = "openai/gpt-6-luna";
export const DEFAULT_REASONING_FALLBACK_1 = "deepseek-flash";
export const DEFAULT_REASONING_FALLBACK_2 = "openai/gpt-4o";

export const DEFAULT_WRITER_PRIMARY = "anthropic/claude-sonnet-5.5";
export const DEFAULT_WRITER_FALLBACK_1 = "deepseek-v4-pro";
export const DEFAULT_WRITER_FALLBACK_2 = "openai/gpt-4o";

export const DEFAULT_AGENT_TEMPERATURES: Record<string, number> = {
  kerem: 0.15,
  arda: 0.15,
  kaan: 0.25,
  bora: 0.25,
  defne: 0.35,
  selin: 0.35,
  emre: 0.45,
  ece: 0.45,
  ipek: 0.45,
  mert: 0.55,
  tarik: 0.55,
  zeynep: 0.55,
};

export function getDefaultAgentTemperature(agentSlug: string): number {
  const normalized = agentSlug
    .trim()
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c");
  return DEFAULT_AGENT_TEMPERATURES[normalized] ?? 0.35;
}

function modelRejectsCustomTemperature(model: string): boolean {
  const lower = model.trim().toLowerCase();
  return (
    /(^|\/)(o1|o3|o4)([-./]|$)/i.test(lower) ||
    lower.includes("deepseek-reasoner") ||
    lower.includes("deepseek-r1")
  );
}

export const FAST_TIMEOUT_MS = 60_000; // 60 sn
export const REASONING_TIMEOUT_MS = 90_000; // 90 sn
export const WRITER_TIMEOUT_MS = 120_000; // 120 sn
const DEFAULT_FAST_MAX_TOKENS = 2500;
const DEFAULT_REASONING_MAX_TOKENS = 4096;
const DEFAULT_WRITER_MAX_TOKENS = 8192; // Claude Sonnet 5 tam çift-katman JSON çıktısının kesilmesini önler
const INTER_PROVIDER_DELAY_MS = 1_500;

export interface RunTaskLLMOptions<T = unknown> {
  tier: AiTaskTier;
  agentSlug: string;
  userPrompt: string;
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  responseSchema?: Record<string, unknown>;
  schema?: ZodType<T>;
  fallbackSystemPrompt?: string;
  /** İsteğe bağlı model zinciri önceliği (örn. kırmızı risk ikinci doğrulaması) */
  overrideModels?: string[];
}

export interface RunTaskLLMResult<T = unknown> {
  text: string;
  data?: T;
  usedProvider: AiProvider;
  usedModel: string;
  durationMs: number;
  agentSlug: string;
  agentName: string;
  appliedRulesCount: number;
  fellBackFromOpenRouter: boolean;
  fallbackReasons: string[];
}

interface AgentPromptContext {
  id: string;
  slug: string;
  name: string;
  provider: string | null;
  primary_model: string | null;
  fallback_model: string | null;
  temperature: number | null;
  system_prompt: string;
  is_active: boolean;
  rules: string[];
}

interface OpenRouterResponse {
  choices?: Array<{
    finish_reason?: string;
    message?: {
      content?: string | null;
      reasoning_content?: string | null;
    };
  }>;
  model?: string;
  error?: {
    message?: string;
    code?: number | string;
  };
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
  }>;
  error?: {
    code?: number;
    message?: string;
  };
}

type ProviderCallOutcome =
  | { ok: true; text: string; usedModel: string; usedProvider: AiProvider }
  | { ok: false; error: string; httpStatus?: number; isTimeout?: boolean };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function asNonEmptyString(val: unknown): string {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : "";
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message?: unknown }).message ?? "");
  }
  return String(err ?? "");
}

function isTimeoutError(err: unknown): boolean {
  const name =
    err && typeof err === "object" && "name" in err
      ? String((err as { name?: unknown }).name ?? "")
      : "";
  const lower = getErrorMessage(err).toLowerCase();
  return (
    name === "TimeoutError" ||
    name === "AbortError" ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("aborted")
  );
}

/**
 * Markdown code fence'leri (```json ... ```) soyup en dıştaki JSON nesnesini/dizisini çıkarır.
 */
export function cleanJsonPayload(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstObj = cleaned.indexOf("{");
  const lastObj = cleaned.lastIndexOf("}");
  const firstArr = cleaned.indexOf("[");
  const lastArr = cleaned.lastIndexOf("]");

  if (
    firstArr !== -1 &&
    lastArr > firstArr &&
    (firstObj === -1 || firstArr < firstObj)
  ) {
    return cleaned.slice(firstArr, lastArr + 1);
  }
  if (firstObj !== -1 && lastObj > firstObj) {
    return cleaned.slice(firstObj, lastObj + 1);
  }
  return cleaned;
}

export function inferProviderForModel(model: string): AiProvider {
  const clean = model.trim().toLowerCase();
  if (clean.includes("/")) return "openrouter";
  if (clean.startsWith("deepseek-")) return "deepseek";
  return "gemini";
}

/**
 * Emekli olmuş model kayıtlarını güncel aktif 3.x / 5.5 sürümlerine yükseltir;
 * geçerli DeepSeek Direct, OpenRouter ve Gemini 3.x model ID'lerini korur.
 */
export function upgradeDeprecatedGeminiModel(
  model: string,
  role: "primary" | "fallback"
): string {
  const trimmed = model.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (lower === "openrouter/free" || lower.startsWith("@cf/") || lower.startsWith("@hf/")) {
    return "";
  }
  if (lower === "anthropic/claude-sonnet-4" || lower === "anthropic/claude-sonnet-5") {
    return "anthropic/claude-sonnet-5.5";
  }
  if (lower === "gemini-2.5-flash" || lower === "gemini-2.5-flash-lite") {
    return role === "primary" ? "gemini-3.8-flash" : "gemini-3.6-flash";
  }
  if (lower === "gemini-2.0-flash") {
    return "gemini-3.6-flash";
  }
  return trimmed;
}

async function resolveProviderChain(
  tier: AiTaskTier,
  agent?: AgentPromptContext
): Promise<string[]> {
  const dbModels: string[] = [];
  if (agent) {
    const p = agent.primary_model
      ? upgradeDeprecatedGeminiModel(agent.primary_model, "primary")
      : "";
    const f = agent.fallback_model
      ? upgradeDeprecatedGeminiModel(agent.fallback_model, "fallback")
      : "";
    if (p) dbModels.push(p);
    if (f) dbModels.push(f);
  }

  let tierDefaults: string[];
  if (tier === "fast") {
    const [p, f1, f2] = await Promise.all([
      getEnv("AI_FAST_PRIMARY"),
      getEnv("AI_FAST_FALLBACK_1"),
      getEnv("AI_FAST_FALLBACK_2"),
    ]);
    tierDefaults = [
      p || DEFAULT_FAST_PRIMARY,
      f1 || DEFAULT_FAST_FALLBACK_1,
      f2 || DEFAULT_FAST_FALLBACK_2,
    ];
  } else if (tier === "reasoning") {
    const [p, f1, f2] = await Promise.all([
      getEnv("AI_REASONING_PRIMARY"),
      getEnv("AI_REASONING_FALLBACK_1"),
      getEnv("AI_REASONING_FALLBACK_2"),
    ]);
    tierDefaults = [
      p || DEFAULT_REASONING_PRIMARY,
      f1 || DEFAULT_REASONING_FALLBACK_1,
      f2 || DEFAULT_REASONING_FALLBACK_2,
    ];
  } else {
    const [p, f1, f2] = await Promise.all([
      getEnv("AI_WRITER_PRIMARY"),
      getEnv("AI_WRITER_FALLBACK_1"),
      getEnv("AI_WRITER_FALLBACK_2"),
    ]);
    tierDefaults = [
      p || DEFAULT_WRITER_PRIMARY,
      f1 || DEFAULT_WRITER_FALLBACK_1,
      f2 || DEFAULT_WRITER_FALLBACK_2,
    ];
  }

  return Array.from(
    new Set(
      [...dbModels, ...tierDefaults]
        .map((m, idx) => upgradeDeprecatedGeminiModel(m, idx === 0 ? "primary" : "fallback"))
        .filter((m) => m.length > 0 && m.toLowerCase() !== "openrouter/free")
    )
  );
}

async function loadAgentPromptContext(
  agentSlug: string,
  fallbackSystemPrompt?: string
): Promise<AgentPromptContext> {
  const defaultCtx: AgentPromptContext = {
    id: "",
    slug: agentSlug,
    name: agentSlug,
    provider: null,
    primary_model: null,
    fallback_model: null,
    temperature: null,
    system_prompt:
      fallbackSystemPrompt ??
      "Sen SüperZeka.club'ın sıfır gürültü, akıcı ve somut Türkçe editoryal yapay zeka ajanısın.",
    is_active: true,
    rules: [],
  };

  const supabase = await getSupabaseAdminClient();
  if (!supabase) return defaultCtx;

  try {
    const { data: agentRow, error: agentErr } = await supabase
      .from("agents")
      .select("*")
      .eq("slug", agentSlug)
      .maybeSingle();

    if (agentErr || !agentRow) {
      if (agentErr) {
        console.warn(`[ai-router] agents(${agentSlug}) uyarısı:`, agentErr.message);
      }
      return defaultCtx;
    }

    const row = agentRow as Record<string, unknown>;
    const id = asNonEmptyString(row.id);
    const parsedTemp =
      typeof row.temperature === "number"
        ? row.temperature
        : typeof row.temperature === "string" && row.temperature.trim() !== ""
          ? Number(row.temperature)
          : Number.NaN;
    const dbTemperature =
      Number.isFinite(parsedTemp) && parsedTemp >= 0 && parsedTemp <= 1.5
        ? Math.min(1, Math.max(0, Math.round(parsedTemp * 100) / 100))
        : null;
    const ctx: AgentPromptContext = {
      id,
      slug: asNonEmptyString(row.slug) || agentSlug,
      name: asNonEmptyString(row.name) || agentSlug,
      provider: asNonEmptyString(row.provider) || null,
      primary_model:
        asNonEmptyString(row.primary_model) || asNonEmptyString(row.model_id) || null,
      fallback_model:
        asNonEmptyString(row.fallback_model) ||
        asNonEmptyString(row.fallback_model_id) ||
        null,
      temperature: dbTemperature,
      system_prompt: asNonEmptyString(row.system_prompt) || defaultCtx.system_prompt,
      is_active: row.is_active !== false,
      rules: [],
    };

    if (!id) return ctx;

    const { data: ruleRows } = await supabase
      .from("agent_rules")
      .select("*")
      .eq("agent_id", id)
      .eq("is_active", true)
      .order("created_at", { ascending: true });

    ctx.rules = ((ruleRows ?? []) as Record<string, unknown>[])
      .map((r) => asNonEmptyString(r.rule_text ?? r.content ?? r.rule))
      .filter(Boolean);

    return ctx;
  } catch (err) {
    console.warn(`[ai-router] loadAgentPromptContext(${agentSlug}) hatası:`, err);
    return defaultCtx;
  }
}

function composeSystemPrompt(
  basePrompt: string,
  fallbackPrompt: string | undefined,
  activeRules: string[]
): string {
  const sections: string[] = [basePrompt.trim()];
  if (
    fallbackPrompt &&
    fallbackPrompt.trim() &&
    !basePrompt.includes(fallbackPrompt.trim().slice(0, 60))
  ) {
    sections.push(`[GÖREV VE KALİTE KALKANI]\n${fallbackPrompt.trim()}`);
  }
  if (activeRules.length > 0) {
    const formatted = activeRules.map((r) => `- ${r}`).join("\n");
    sections.push(`[EDİTORYAL GERİ BİLDİRİM KURALLARI]\n${formatted}`);
  }
  return sections.join("\n\n");
}

async function callOpenRouterWithAbort(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  jsonMode: boolean;
  temperature: number;
  maxOutputTokens: number;
  timeoutMs: number;
}): Promise<ProviderCallOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  const timeoutSec = Math.round(params.timeoutMs / 1000);

  try {
    const isAnthropic = params.model.toLowerCase().startsWith("anthropic/");
    const effectiveUserPrompt =
      params.jsonMode && isAnthropic
        ? `${params.userPrompt}\n\n[KESİN JSON ÇIKTI KURALI]: Yanıtına doğrudan '{' karakteri ile başla, markdown code fence (\`\`\`) veya ön/son açıklama yazma; tüm string içindeki satır sonlarını \\n olarak kaçışla.`
        : params.userPrompt;

    const allowTempInitial = !modelRejectsCustomTemperature(params.model);
    const sendRequest = async (
      includeResponseFormat: boolean,
      includeReasoning: boolean,
      includeTemperature: boolean
    ) => {
      const requestBody: Record<string, unknown> = {
        model: params.model,
        ...(includeTemperature ? { temperature: params.temperature } : {}),
        max_tokens: params.maxOutputTokens,
        ...(includeResponseFormat ? { response_format: { type: "json_object" } } : {}),
        // Anthropic Claude Sonnet 5.5 adaptive thinking tokenlarının JSON bütçesini yemesini önle
        ...(isAnthropic && includeReasoning
          ? { reasoning: { effort: "low", exclude: true } }
          : {}),
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: effectiveUserPrompt },
        ],
      };

      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${params.apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://superzeka.club",
          "X-Title": "SuperZeka.club Newsroom v2",
        },
        body: JSON.stringify(requestBody),
      });

      const payload = (await res.json().catch(() => ({}))) as OpenRouterResponse;
      return { res, payload };
    };

    // Anthropic Sonnet 5.5 dahil jsonMode açıkken `response_format: { type: "json_object" }` + `reasoning` gönder;
    // HTTP 400 dönerse temperature / response_format / reasoning kademeli temiz retry yap.
    let useTemperature = allowTempInitial;
    let { res, payload } = await sendRequest(params.jsonMode, isAnthropic, useTemperature);
    if (
      !res.ok &&
      res.status === 400 &&
      useTemperature &&
      /temperature/i.test(payload.error?.message ?? "")
    ) {
      console.warn(
        `[ai-router] OpenRouter (${params.model}) temperature ile HTTP 400 döndü; temperature olmadan retry yapılıyor...`
      );
      useTemperature = false;
      ({ res, payload } = await sendRequest(params.jsonMode, isAnthropic, false));
    }
    if (!res.ok && res.status === 400 && params.jsonMode) {
      console.warn(
        `[ai-router] OpenRouter (${params.model}) response_format ile HTTP 400 döndü; response_format olmadan retry yapılıyor...`
      );
      ({ res, payload } = await sendRequest(false, isAnthropic, useTemperature));
    }
    if (!res.ok && res.status === 400 && isAnthropic) {
      console.warn(
        `[ai-router] OpenRouter (${params.model}) reasoning parametresi ile HTTP 400 döndü; reasoning olmadan retry yapılıyor...`
      );
      ({ res, payload } = await sendRequest(false, false, useTemperature));
    }

    if (!res.ok || payload.error) {
      return {
        ok: false,
        httpStatus: res.status,
        error:
          payload.error?.message || `OpenRouter API hatası (HTTP ${res.status})`,
      };
    }

    const firstChoice = payload.choices?.[0];
    let text = firstChoice?.message?.content?.trim() ?? "";
    if (!text && params.jsonMode && firstChoice?.message?.reasoning_content) {
      const candidateFromReasoning = cleanJsonPayload(firstChoice.message.reasoning_content);
      try {
        JSON.parse(candidateFromReasoning);
        text = candidateFromReasoning;
      } catch {
        // ham reasoning metnini sızdırma
      }
    }
    if (!text) {
      return {
        ok: false,
        error: `OpenRouter (${params.model}) boş yanıt döndürdü (finish=${firstChoice?.finish_reason ?? "?"}).`,
      };
    }

    return {
      ok: true,
      text,
      usedModel: payload.model || params.model,
      usedProvider: "openrouter",
    };
  } catch (err) {
    const timedOut = isTimeoutError(err);
    return {
      ok: false,
      isTimeout: timedOut,
      error: timedOut
        ? `OpenRouter (${params.model}) ${timeoutSec} sn zaman aşımına uğradı.`
        : getErrorMessage(err) || "OpenRouter ağ hatası",
    };
  } finally {
    clearTimeout(timer);
  }
}

async function callDeepSeekDirectWithAbort(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  jsonMode: boolean;
  temperature: number;
  maxOutputTokens: number;
  timeoutMs: number;
}): Promise<ProviderCallOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  const timeoutSec = Math.round(params.timeoutMs / 1000);

  try {
    // Uzun JSON çıktılarında (editor_review, post_fact_check, write_article) reasoning token bütçesi
    // boş content üretmesin diye DeepSeek Direct için alt sınır 4096 token olarak zorlanır.
    const effectiveMaxTokens = Math.min(
      8192,
      Math.max(params.maxOutputTokens, params.jsonMode ? 4096 : 2048)
    );
    let useTemperature = !modelRejectsCustomTemperature(params.model);

    // DeepSeek JSON modunda mesajlarda "JSON" kelimesinin geçmesi gerekir
    const effectiveUserPrompt =
      params.jsonMode && !/\bjson\b/i.test(params.userPrompt)
        ? `${params.userPrompt}\n\nYanıtını yalnızca geçerli bir JSON nesnesi olarak döndür.`
        : params.userPrompt;

    const sendRequest = async (
      includeResponseFormat: boolean,
      includeTemperature: boolean
    ) => {
      const requestBody: Record<string, unknown> = {
        model: params.model,
        ...(includeTemperature ? { temperature: params.temperature } : {}),
        max_tokens: effectiveMaxTokens,
        ...(includeResponseFormat ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: effectiveUserPrompt },
        ],
      };

      const res = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${params.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      const payload = (await res.json().catch(() => ({}))) as OpenRouterResponse;
      return { res, payload };
    };

    const extractDeepSeekText = (resp: OpenRouterResponse): string => {
      const choice = resp.choices?.[0];
      const direct = choice?.message?.content?.trim() ?? "";
      if (direct) return direct;
      const reasoning = choice?.message?.reasoning_content?.trim() ?? "";
      if (!reasoning) return "";
      if (params.jsonMode) {
        const candidate = cleanJsonPayload(reasoning);
        try {
          JSON.parse(candidate);
          return candidate;
        } catch {
          return "";
        }
      }
      return reasoning;
    };

    let { res, payload } = await sendRequest(params.jsonMode, useTemperature);
    if (
      !res.ok &&
      res.status === 400 &&
      useTemperature &&
      /temperature/i.test(payload.error?.message ?? "")
    ) {
      console.warn(
        `[ai-router] DeepSeek Direct (${params.model}) temperature ile HTTP 400 döndü; temperature olmadan retry yapılıyor...`
      );
      useTemperature = false;
      ({ res, payload } = await sendRequest(params.jsonMode, false));
    }
    if (!res.ok && res.status === 400 && params.jsonMode) {
      console.warn(
        `[ai-router] DeepSeek Direct (${params.model}) response_format ile HTTP 400 döndü; response_format olmadan retry yapılıyor...`
      );
      ({ res, payload } = await sendRequest(false, useTemperature));
    }

    if (!res.ok || payload.error) {
      return {
        ok: false,
        httpStatus: res.status,
        error:
          payload.error?.message || `DeepSeek Direct API hatası (HTTP ${res.status})`,
      };
    }

    let text = extractDeepSeekText(payload);

    // DeepSeek bazen json_object kısıtında boş content dönebiliyor; response_format olmadan 1 kez daha dene
    if (!text && params.jsonMode) {
      const finishReason = payload.choices?.[0]?.finish_reason ?? "unknown";
      console.warn(
        `[ai-router] DeepSeek Direct (${params.model}) boş content döndürdü (finish=${finishReason}, max_tokens=${effectiveMaxTokens}); response_format olmadan 1 kez yeniden deneniyor...`
      );
      const retry = await sendRequest(false, useTemperature);
      if (retry.res.ok && !retry.payload.error) {
        payload = retry.payload;
        text = extractDeepSeekText(retry.payload);
      }
    }

    if (!text) {
      const finishReason = payload.choices?.[0]?.finish_reason ?? "unknown";
      const reasoningLen = payload.choices?.[0]?.message?.reasoning_content?.length ?? 0;
      return {
        ok: false,
        error: `DeepSeek Direct (${params.model}) boş yanıt döndürdü (finish=${finishReason}, reasoning_chars=${reasoningLen}).`,
      };
    }

    return {
      ok: true,
      text,
      usedModel: payload.model || params.model,
      usedProvider: "deepseek",
    };
  } catch (err) {
    const timedOut = isTimeoutError(err);
    return {
      ok: false,
      isTimeout: timedOut,
      error: timedOut
        ? `DeepSeek Direct (${params.model}) ${timeoutSec} sn zaman aşımına uğradı.`
        : getErrorMessage(err) || "DeepSeek Direct ağ hatası",
    };
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiDirectWithAbort(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  jsonMode: boolean;
  temperature: number;
  maxOutputTokens: number;
  responseSchema?: Record<string, unknown>;
  timeoutMs: number;
}): Promise<ProviderCallOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  const timeoutSec = Math.round(params.timeoutMs / 1000);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent`;

  try {
    const generationConfig: Record<string, unknown> = {
      temperature: params.temperature,
      maxOutputTokens: params.maxOutputTokens,
    };
    if (params.jsonMode) {
      generationConfig.responseMimeType = "application/json";
      if (params.responseSchema) {
        generationConfig.responseSchema = params.responseSchema;
      }
    }

    const res = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": params.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: params.systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: params.userPrompt }],
          },
        ],
        generationConfig,
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as GeminiResponse;
    if (!res.ok || payload.error) {
      return {
        ok: false,
        httpStatus: res.status,
        error:
          payload.error?.message || `Gemini API hatası (HTTP ${res.status})`,
      };
    }

    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    const text =
      parts
        .filter((p) => !p.thought && typeof p.text === "string")
        .map((p) => p.text)
        .join("")
        .trim() ||
      parts
        .map((p) => p.text ?? "")
        .join("")
        .trim();

    if (!text) {
      return {
        ok: false,
        error: `Gemini (${params.model}) boş yanıt döndürdü.`,
      };
    }

    return {
      ok: true,
      text,
      usedModel: params.model,
      usedProvider: "gemini",
    };
  } catch (err) {
    const timedOut = isTimeoutError(err);
    return {
      ok: false,
      isTimeout: timedOut,
      error: timedOut
        ? `Gemini (${params.model}) ${timeoutSec} sn zaman aşımına uğradı.`
        : getErrorMessage(err) || "Gemini ağ hatası",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Gerçek Çoklu Sağlayıcı AI Yönlendiricisi v2 (Anthropic Claude + OpenAI + DeepSeek + Gemini Direct).
 * - Hızlı katman (60 sn): Gemini Flash -> OpenRouter GPT-4o-mini -> OpenRouter DeepSeek Chat
 * - Yazım katmanı (120 sn): OpenRouter Claude Sonnet 4 -> OpenRouter GPT-4o -> Gemini Flash/Pro
 * - 429/500/502/503/529, boş yanıt, bozuk JSON veya Zod şema doğrulama hatasında
 *   anında bir sonraki FARKLI sağlayıcıya düşer.
 */
export async function runTaskLLM<T = unknown>(
  options: RunTaskLLMOptions<T>
): Promise<RunTaskLLMResult<T>> {
  const startedAt = Date.now();
  const {
    tier,
    agentSlug,
    userPrompt,
    jsonMode = false,
    temperature: explicitTemperature,
    maxOutputTokens: explicitMaxTokens,
    responseSchema,
    schema,
    fallbackSystemPrompt,
    overrideModels,
  } = options;

  const maxOutputTokens =
    explicitMaxTokens ??
    (tier === "writer"
      ? DEFAULT_WRITER_MAX_TOKENS
      : tier === "reasoning"
        ? DEFAULT_REASONING_MAX_TOKENS
        : DEFAULT_FAST_MAX_TOKENS);

  const [agent, openrouterKey, deepseekKey, geminiKey] = await Promise.all([
    loadAgentPromptContext(agentSlug, fallbackSystemPrompt),
    getEnv("OPENROUTER_API_KEY"),
    getEnv("DEEPSEEK_API_KEY"),
    getEnv("GEMINI_API_KEY"),
  ]);

  // Ajan bazlı sıcaklık (temperature): önce DB `public.agents.temperature`, yoksa rol varsayılanı veya çağrı parametresi
  const temperature =
    typeof agent.temperature === "number" && Number.isFinite(agent.temperature)
      ? agent.temperature
      : typeof explicitTemperature === "number" && Number.isFinite(explicitTemperature)
        ? explicitTemperature
        : getDefaultAgentTemperature(agent.slug);

  const baseChain = await resolveProviderChain(tier, agent);
  const chain =
    Array.isArray(overrideModels) && overrideModels.length > 0
      ? Array.from(
          new Set(
            [...overrideModels, ...baseChain]
              .map((m) => m.trim())
              .filter((m) => m.length > 0)
          )
        )
      : baseChain;

  if (!agent.is_active) {
    throw new Error(`"${agent.name}" ajanı şu anda pasif durumda.`);
  }

  if (!openrouterKey && !deepseekKey && !geminiKey) {
    throw new Error(
      "Ne OPENROUTER_API_KEY, ne DEEPSEEK_API_KEY ne de GEMINI_API_KEY ortamda tanımlı. En az bir sağlayıcı anahtarı gereklidir."
    );
  }

  const timeoutMs =
    tier === "writer"
      ? WRITER_TIMEOUT_MS
      : tier === "reasoning"
        ? REASONING_TIMEOUT_MS
        : FAST_TIMEOUT_MS;
  const finalSystemPrompt = composeSystemPrompt(
    agent.system_prompt,
    fallbackSystemPrompt,
    agent.rules
  );

  const attemptErrors: string[] = [];
  const primaryProvider = chain[0] ? inferProviderForModel(chain[0]) : "gemini";

  for (let i = 0; i < chain.length; i += 1) {
    const model = chain[i];
    const provider = inferProviderForModel(model);

    if (provider === "openrouter" && !openrouterKey) {
      attemptErrors.push(`${model}: OPENROUTER_API_KEY eksik (atlandı)`);
      continue;
    }
    if (provider === "deepseek" && !deepseekKey) {
      attemptErrors.push(`${model}: DEEPSEEK_API_KEY eksik (atlandı)`);
      continue;
    }
    if (provider === "gemini" && !geminiKey) {
      attemptErrors.push(`${model}: GEMINI_API_KEY eksik (atlandı)`);
      continue;
    }

    if (i > 0 && attemptErrors.length > 0) {
      await sleep(INTER_PROVIDER_DELAY_MS);
    }

    const outcome =
      provider === "openrouter"
        ? await callOpenRouterWithAbort({
            apiKey: openrouterKey!,
            model,
            systemPrompt: finalSystemPrompt,
            userPrompt,
            jsonMode: jsonMode || Boolean(schema),
            temperature,
            maxOutputTokens,
            timeoutMs,
          })
        : provider === "deepseek"
          ? await callDeepSeekDirectWithAbort({
              apiKey: deepseekKey!,
              model,
              systemPrompt: finalSystemPrompt,
              userPrompt,
              jsonMode: jsonMode || Boolean(schema),
              temperature,
              maxOutputTokens,
              timeoutMs,
            })
          : await callGeminiDirectWithAbort({
              apiKey: geminiKey!,
              model,
              systemPrompt: finalSystemPrompt,
              userPrompt,
              jsonMode: jsonMode || Boolean(schema),
              temperature,
              maxOutputTokens,
              responseSchema,
              timeoutMs,
            });

    if (!outcome.ok) {
      console.warn(
        `[ai-router:${tier}] "${agent.name}" → ${model} başarısız (${outcome.httpStatus ?? "net/timeout"}): ${outcome.error}`
      );
      attemptErrors.push(`${model}: ${outcome.error}`);
      continue;
    }

    // JSON / Zod doğrulama katmanı: bozuk JSON veya şema ihlali varsa sıradaki sağlayıcıya düş
    if (jsonMode || schema) {
      const cleaned = cleanJsonPayload(outcome.text);
      let parsed: unknown;
      try {
        parsed = JSON.parse(cleaned);
      } catch (parseErr) {
        const msg = `Geçersiz JSON çıktısı (${parseErr instanceof Error ? parseErr.message : "parse error"})`;
        console.warn(`[ai-router:${tier}] ${model} ${msg}; sonraki sağlayıcı deneniyor...`);
        attemptErrors.push(`${model}: ${msg}`);
        continue;
      }

      if (schema) {
        const validation = schema.safeParse(parsed);
        if (!validation.success) {
          const issues = validation.error.issues
            .slice(0, 3)
            .map((iss) => `${iss.path.join(".")}: ${iss.message}`)
            .join("; ");
          console.warn(
            `[ai-router:${tier}] ${model} Zod şema doğrulaması başarısız (${issues}); sonraki sağlayıcı deneniyor...`
          );
          attemptErrors.push(`${model}: Şema hatası (${issues})`);
          continue;
        }

        return {
          text: cleaned,
          data: validation.data,
          usedProvider: outcome.usedProvider,
          usedModel: outcome.usedModel,
          durationMs: Date.now() - startedAt,
          agentSlug: agent.slug,
          agentName: agent.name,
          appliedRulesCount: agent.rules.length,
          fellBackFromOpenRouter:
            primaryProvider === "openrouter" && outcome.usedProvider === "gemini",
          fallbackReasons: attemptErrors,
        };
      }

      return {
        text: cleaned,
        data: parsed as T,
        usedProvider: outcome.usedProvider,
        usedModel: outcome.usedModel,
        durationMs: Date.now() - startedAt,
        agentSlug: agent.slug,
        agentName: agent.name,
        appliedRulesCount: agent.rules.length,
        fellBackFromOpenRouter:
          primaryProvider === "openrouter" && outcome.usedProvider === "gemini",
        fallbackReasons: attemptErrors,
      };
    }

    return {
      text: outcome.text,
      usedProvider: outcome.usedProvider,
      usedModel: outcome.usedModel,
      durationMs: Date.now() - startedAt,
      agentSlug: agent.slug,
      agentName: agent.name,
      appliedRulesCount: agent.rules.length,
      fellBackFromOpenRouter:
        primaryProvider === "openrouter" && outcome.usedProvider === "gemini",
      fallbackReasons: attemptErrors,
    };
  }

  throw new Error(
    `Tüm AI sağlayıcı katmanları başarısız (${tier}): ${attemptErrors.join(" | ")}`
  );
}
