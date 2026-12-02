import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getEnv } from "@/lib/env";

export type AiProvider = "gemini" | "openrouter";

export const DEFAULT_PRIMARY_MODEL = "gemini-2.5-flash";
export const DEFAULT_FALLBACK_MODEL = "gemini-2.5-flash-lite";

const DEFAULT_MAX_OUTPUT_TOKENS = 8192;
const PRIMARY_FETCH_TIMEOUT_MS = 45_000;
const FALLBACK_FETCH_TIMEOUT_MS = 45_000;

export interface RunAgentLLMOptions {
  agentSlug: string;
  userPrompt: string;
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  responseSchema?: Record<string, unknown>;
  fallbackSystemPrompt?: string;
}

export interface RunAgentLLMResult {
  text: string;
  usedProvider: AiProvider;
  usedModel: string;
  agentSlug: string;
  agentName: string;
  appliedRulesCount: number;
  fellBackFromOpenRouter: boolean;
}

interface AgentRecord {
  id: string;
  slug: string;
  name: string;
  provider: AiProvider;
  primary_model: string;
  fallback_model: string;
  system_prompt: string;
  is_active: boolean;
}

interface OpenRouterResponse {
  choices?: Array<{
    message?: {
      content?: string;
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

type ModelCallOutcome =
  | { ok: true; text: string; usedModel: string; usedProvider: AiProvider }
  | {
      ok: false;
      error: string;
      httpStatus?: number;
      isTimeout?: boolean;
      shouldFallback: boolean;
    };

function asNonEmptyString(value: unknown): string {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : "";
}

function getErrorName(err: unknown): string {
  if (err && typeof err === "object" && "name" in err) {
    return String((err as { name?: unknown }).name ?? "");
  }
  return "";
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message?: unknown }).message ?? "");
  }
  return String(err ?? "");
}

function isTimeoutError(err: unknown): boolean {
  const name = getErrorName(err);
  const lower = getErrorMessage(err).toLowerCase();
  return (
    name === "TimeoutError" ||
    name === "AbortError" ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("aborted")
  );
}

function isRetryableFailure(httpStatus: number, message: string): boolean {
  if (
    httpStatus === 408 ||
    httpStatus === 429 ||
    httpStatus === 404 ||
    (httpStatus >= 500 && httpStatus < 600)
  ) {
    return true;
  }
  const lower = message.toLowerCase();
  return (
    lower.includes("high demand") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("no longer available") ||
    lower.includes("not found") ||
    lower.includes("overloaded") ||
    lower.includes("unavailable") ||
    lower.includes("resource exhausted") ||
    lower.includes("timeout") ||
    lower.includes("deadline") ||
    lower.includes("temporarily")
  );
}

function resolveDefaultFallback(primaryModel: string): string {
  return primaryModel === DEFAULT_FALLBACK_MODEL
    ? DEFAULT_PRIMARY_MODEL
    : DEFAULT_FALLBACK_MODEL;
}

async function loadAgentAndActiveRules(
  agentSlug: string,
  fallbackSystemPrompt?: string
): Promise<{ agent: AgentRecord; rules: string[] }> {
  const defaultAgent: AgentRecord = {
    id: "",
    slug: agentSlug,
    name: agentSlug,
    provider: "gemini",
    primary_model: DEFAULT_PRIMARY_MODEL,
    fallback_model: DEFAULT_FALLBACK_MODEL,
    system_prompt:
      fallbackSystemPrompt ??
      "Sen SüperZeka.club'ın sıfır gürültü, akıcı ve somut Türkçe editoryal yapay zeka ajanısın.",
    is_active: true,
  };

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return { agent: defaultAgent, rules: [] };
  }

  try {
    const { data: agentRow, error: agentErr } = await supabase
      .from("agents")
      .select("*")
      .eq("slug", agentSlug)
      .maybeSingle();

    if (agentErr || !agentRow) {
      if (agentErr) {
        console.warn(
          `[ai/router] agents(${agentSlug}) sorgu uyarısı:`,
          agentErr.message
        );
      }
      return { agent: defaultAgent, rules: [] };
    }

    const row = agentRow as Record<string, unknown>;
    const provider: AiProvider =
      row.provider === "openrouter" ? "openrouter" : "gemini";

    // Yalnızca Supabase'deki primary_model / model_id ve fallback_model / fallback_model_id kullanılır;
    // veritabanı boş dönerse tek varsayılan gemini-2.5-flash (yedek gemini-2.5-flash-lite).
    const primaryModel =
      asNonEmptyString(row.primary_model) ||
      asNonEmptyString(row.model_id) ||
      DEFAULT_PRIMARY_MODEL;

    const fallbackModel =
      asNonEmptyString(row.fallback_model) ||
      asNonEmptyString(row.fallback_model_id) ||
      resolveDefaultFallback(primaryModel);

    const agent: AgentRecord = {
      id: String(row.id ?? ""),
      slug: String(row.slug ?? agentSlug),
      name: String(row.name ?? agentSlug),
      provider,
      primary_model: primaryModel,
      fallback_model: fallbackModel,
      system_prompt:
        asNonEmptyString(row.system_prompt) || defaultAgent.system_prompt,
      is_active: row.is_active !== false,
    };

    if (!agent.id) {
      return { agent, rules: [] };
    }

    const { data: ruleRows, error: rulesErr } = await supabase
      .from("agent_rules")
      .select("*")
      .eq("agent_id", agent.id)
      .eq("is_active", true)
      .order("created_at", { ascending: true });

    if (rulesErr) {
      console.warn(
        `[ai/router] agent_rules(${agentSlug}) sorgu uyarısı:`,
        rulesErr.message
      );
      return { agent, rules: [] };
    }

    const rules = (ruleRows ?? [])
      .map((r) => {
        const rec = r as Record<string, unknown>;
        const txt = rec.rule_text ?? rec.content ?? rec.rule;
        return typeof txt === "string" ? txt.trim() : "";
      })
      .filter(Boolean);

    return { agent, rules };
  } catch (err) {
    console.error(`[ai/router] loadAgentAndActiveRules(${agentSlug}) hatası:`, err);
    return { agent: defaultAgent, rules: [] };
  }
}

function composeSystemPrompt(basePrompt: string, activeRules: string[]): string {
  if (activeRules.length === 0) return basePrompt;
  const formattedRules = activeRules.map((rule) => `- ${rule}`).join("\n");
  return `${basePrompt.trim()}\n\n[EDİTORYAL GERİ BİLDİRİM KURALLARI]\n${formattedRules}`;
}

async function callOpenRouter(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  jsonMode: boolean;
  temperature: number;
  maxOutputTokens?: number;
  timeoutMs: number;
}): Promise<ModelCallOutcome> {
  const timeoutSec = Math.round(params.timeoutMs / 1000);
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(params.timeoutMs),
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://superzeka.club",
        "X-Title": "SuperZeka.club Editorial Agents",
      },
      body: JSON.stringify({
        model: params.model,
        temperature: params.temperature,
        max_tokens: params.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
        ...(params.jsonMode ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as OpenRouterResponse;
    if (!res.ok || payload.error) {
      const msg =
        payload.error?.message || `OpenRouter API hatası (HTTP ${res.status})`;
      return {
        ok: false,
        error: msg,
        httpStatus: res.status,
        shouldFallback: true,
      };
    }

    const text = payload.choices?.[0]?.message?.content?.trim();
    if (!text) {
      return {
        ok: false,
        error: `OpenRouter (${params.model}) boş içerik döndürdü.`,
        shouldFallback: true,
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
      shouldFallback: true,
      error: timedOut
        ? `OpenRouter (${params.model}) ${timeoutSec} sn zaman aşımına uğradı.`
        : getErrorMessage(err) || "OpenRouter ağ hatası",
    };
  }
}

async function callSingleGeminiModel(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  jsonMode: boolean;
  temperature: number;
  maxOutputTokens?: number;
  responseSchema?: Record<string, unknown>;
  timeoutMs: number;
}): Promise<ModelCallOutcome> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent`;
  const timeoutSec = Math.round(params.timeoutMs / 1000);

  try {
    const generationConfig: Record<string, unknown> = {
      temperature: params.temperature,
      maxOutputTokens: params.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
    };
    if (params.jsonMode) {
      generationConfig.responseMimeType = "application/json";
      if (params.responseSchema) {
        generationConfig.responseSchema = params.responseSchema;
      }
    }

    const res = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(params.timeoutMs),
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
    const errMsg =
      payload.error?.message || `Gemini API hatası (HTTP ${res.status})`;

    if (!res.ok || payload.error) {
      console.warn(
        `[ai/router] Gemini "${params.model}" başarısız (HTTP ${res.status}): ${errMsg}`
      );
      return {
        ok: false,
        error: errMsg,
        httpStatus: res.status,
        shouldFallback: isRetryableFailure(res.status, errMsg),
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
        error: `Gemini "${params.model}" boş yanıt döndürdü.`,
        shouldFallback: true,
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
    const errMsg = timedOut
      ? `Gemini "${params.model}" ${timeoutSec} sn zaman aşımına uğradı.`
      : getErrorMessage(err) || "Gemini ağ hatası";
    console.warn(`[ai/router] Gemini "${params.model}" hata/timeout: ${errMsg}`);
    return {
      ok: false,
      error: errMsg,
      shouldFallback: true,
      isTimeout: timedOut,
    };
  }
}

function resolveProviderForModel(model: string, agentProvider: AiProvider): AiProvider {
  if (model.includes("/")) return "openrouter";
  return agentProvider === "openrouter" ? "gemini" : agentProvider;
}

async function invokeModel(params: {
  model: string;
  agentProvider: AiProvider;
  openrouterKey?: string;
  geminiKey?: string;
  systemPrompt: string;
  userPrompt: string;
  jsonMode: boolean;
  temperature: number;
  maxOutputTokens?: number;
  responseSchema?: Record<string, unknown>;
  timeoutMs: number;
}): Promise<ModelCallOutcome> {
  const provider = resolveProviderForModel(params.model, params.agentProvider);

  if (provider === "openrouter") {
    if (!params.openrouterKey) {
      return {
        ok: false,
        error: `OPENROUTER_API_KEY tanımlı değil (${params.model}).`,
        shouldFallback: true,
      };
    }
    return callOpenRouter({
      apiKey: params.openrouterKey,
      model: params.model,
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt,
      jsonMode: params.jsonMode,
      temperature: params.temperature,
      maxOutputTokens: params.maxOutputTokens,
      timeoutMs: params.timeoutMs,
    });
  }

  if (!params.geminiKey) {
    return {
      ok: false,
      error: `GEMINI_API_KEY tanımlı değil (${params.model}).`,
      shouldFallback: true,
    };
  }

  return callSingleGeminiModel({
    apiKey: params.geminiKey,
    model: params.model,
    systemPrompt: params.systemPrompt,
    userPrompt: params.userPrompt,
    jsonMode: params.jsonMode,
    temperature: params.temperature,
    maxOutputTokens: params.maxOutputTokens,
    responseSchema: params.responseSchema,
    timeoutMs: params.timeoutMs,
  });
}

/**
 * Hibrit AI Model Yönlendiricisi (Gemini Direct + OpenRouter).
 * 1) Supabase'den ajanın `primary_model` (`model_id`), `fallback_model` (`fallback_model_id`)
 *    ve aktif geri bildirim kurallarını (`agent_rules`) çeker. Veritabanı boşsa tek varsayılan
 *    `gemini-2.5-flash` (yedek `gemini-2.5-flash-lite`) kullanılır.
 * 2) Birincil modele en az 45 sn zaman aşımı ile istek atar.
 * 3) Birincil model timeout, 429 veya 5xx/hata verirse işi FAILED yapmadan önce otomatik olarak
 *    yedek modele (`fallback_model`) düşüp 45 sn zaman aşımı ile 1 kez daha dener.
 * 4) Yalnızca hem birincil hem yedek model başarısız olursa hata fırlatır.
 */
export async function runAgentLLM(
  options: RunAgentLLMOptions
): Promise<RunAgentLLMResult> {
  const {
    agentSlug,
    userPrompt,
    jsonMode = false,
    temperature = 0.45,
    maxOutputTokens = DEFAULT_MAX_OUTPUT_TOKENS,
    responseSchema,
    fallbackSystemPrompt,
  } = options;

  const { agent, rules } = await loadAgentAndActiveRules(
    agentSlug,
    fallbackSystemPrompt
  );

  if (!agent.is_active) {
    throw new Error(`"${agent.name}" ajanı şu anda pasif durumda.`);
  }

  const finalSystemPrompt = composeSystemPrompt(agent.system_prompt, rules);
  const [openrouterKey, geminiKey] = await Promise.all([
    getEnv("OPENROUTER_API_KEY"),
    getEnv("GEMINI_API_KEY"),
  ]);

  if (!geminiKey && !openrouterKey) {
    throw new Error(
      "Ne OPENROUTER_API_KEY ne de GEMINI_API_KEY sunucuda tanımlı. Lütfen en az bir sağlayıcı anahtarını ekleyin."
    );
  }

  const primaryModel = agent.primary_model || DEFAULT_PRIMARY_MODEL;
  const primaryProvider = resolveProviderForModel(primaryModel, agent.provider);

  // 1) Birincil model çağrısı (45 sn timeout)
  const primary = await invokeModel({
    model: primaryModel,
    agentProvider: agent.provider,
    openrouterKey,
    geminiKey,
    systemPrompt: finalSystemPrompt,
    userPrompt,
    jsonMode,
    temperature,
    maxOutputTokens,
    responseSchema,
    timeoutMs: PRIMARY_FETCH_TIMEOUT_MS,
  });

  if (primary.ok) {
    return {
      text: primary.text,
      usedProvider: primary.usedProvider,
      usedModel: primary.usedModel,
      agentSlug: agent.slug,
      agentName: agent.name,
      appliedRulesCount: rules.length,
      fellBackFromOpenRouter: false,
    };
  }

  const fallbackModel =
    agent.fallback_model && agent.fallback_model !== primaryModel
      ? agent.fallback_model
      : resolveDefaultFallback(primaryModel);

  // 2) Birincil model timeout, 429, 5xx veya geçici hata verdiyse yedek modele düş ve 1 kez daha dene
  if (
    fallbackModel &&
    fallbackModel !== primaryModel &&
    (primary.shouldFallback || primary.isTimeout)
  ) {
    console.warn(
      `[ai/router] "${agent.name}" birincil model (${primaryModel}) başarısız: ${primary.error}. Yedek model (${fallbackModel}) 45 sn zaman aşımı ile deneniyor...`
    );

    const secondary = await invokeModel({
      model: fallbackModel,
      agentProvider: agent.provider,
      openrouterKey,
      geminiKey,
      systemPrompt: finalSystemPrompt,
      userPrompt,
      jsonMode,
      temperature,
      maxOutputTokens,
      responseSchema,
      timeoutMs: FALLBACK_FETCH_TIMEOUT_MS,
    });

    if (secondary.ok) {
      return {
        text: secondary.text,
        usedProvider: secondary.usedProvider,
        usedModel: secondary.usedModel,
        agentSlug: agent.slug,
        agentName: agent.name,
        appliedRulesCount: rules.length,
        fellBackFromOpenRouter:
          primaryProvider === "openrouter" && secondary.usedProvider === "gemini",
      };
    }

    throw new Error(
      `Birincil model (${primaryModel}) başarısız: ${primary.error} | Yedek model (${fallbackModel}) başarısız: ${secondary.error}`
    );
  }

  throw new Error(`Birincil model (${primaryModel}) başarısız: ${primary.error}`);
}
