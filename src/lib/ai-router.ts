import type { ZodType } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getEnv } from "@/lib/env";

export type AiProvider = "gemini" | "openrouter";
export type AiTaskTier = "fast" | "writer";

// ----------------------------------------------------------------------------
// Görev Bazlı Sağlayıcı Matrisi — Tüm model slug'ları env ile ezilebilir.
// NOT: `openrouter/free` kesinlikle kullanılmaz.
// ----------------------------------------------------------------------------
export const DEFAULT_FAST_PRIMARY = "gemini-3.5-flash-lite";
export const DEFAULT_FAST_FALLBACK_1 = "openai/gpt-4o-mini";
export const DEFAULT_FAST_FALLBACK_2 = "deepseek/deepseek-chat";

export const DEFAULT_WRITER_PRIMARY = "anthropic/claude-sonnet-4";
export const DEFAULT_WRITER_FALLBACK_1 = "openai/gpt-4o";
export const DEFAULT_WRITER_FALLBACK_2 = "gemini-3.5-flash";

export const FAST_TIMEOUT_MS = 60_000; // 60 sn
export const WRITER_TIMEOUT_MS = 120_000; // 120 sn
const DEFAULT_MAX_OUTPUT_TOKENS = 8192;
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
}

interface AgentPromptContext {
  id: string;
  slug: string;
  name: string;
  system_prompt: string;
  is_active: boolean;
  rules: string[];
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
  return model.includes("/") ? "openrouter" : "gemini";
}

/**
 * Eski `gemini-2.5-*` kayıtlarını kırmadan aktif Gemini 3.5 Flash hattına yönlendirir.
 */
export function upgradeDeprecatedGeminiModel(
  model: string,
  role: "primary" | "fallback"
): string {
  const trimmed = model.trim();
  if (!trimmed || trimmed.includes("/")) return trimmed;
  const lower = trimmed.toLowerCase();
  if (lower === "gemini-2.5-flash" || lower === "gemini-2.5-flash-lite") {
    return role === "primary" ? DEFAULT_FAST_PRIMARY : DEFAULT_WRITER_FALLBACK_2;
  }
  return trimmed;
}

async function resolveProviderChain(tier: AiTaskTier): Promise<string[]> {
  if (tier === "fast") {
    const [p, f1, f2] = await Promise.all([
      getEnv("AI_FAST_PRIMARY"),
      getEnv("AI_FAST_FALLBACK_1"),
      getEnv("AI_FAST_FALLBACK_2"),
    ]);
    return Array.from(
      new Set(
        [
          p || DEFAULT_FAST_PRIMARY,
          f1 || DEFAULT_FAST_FALLBACK_1,
          f2 || DEFAULT_FAST_FALLBACK_2,
        ]
          .map((m) => m.trim())
          .filter((m) => m.length > 0 && m.toLowerCase() !== "openrouter/free")
      )
    );
  }

  const [p, f1, f2] = await Promise.all([
    getEnv("AI_WRITER_PRIMARY"),
    getEnv("AI_WRITER_FALLBACK_1"),
    getEnv("AI_WRITER_FALLBACK_2"),
  ]);
  return Array.from(
    new Set(
      [
        p || DEFAULT_WRITER_PRIMARY,
        f1 || DEFAULT_WRITER_FALLBACK_1,
        f2 || DEFAULT_WRITER_FALLBACK_2,
      ]
        .map((m) => m.trim())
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
      .select("id, slug, name, system_prompt, is_active")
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
    const ctx: AgentPromptContext = {
      id,
      slug: asNonEmptyString(row.slug) || agentSlug,
      name: asNonEmptyString(row.name) || agentSlug,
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
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://superzeka.club",
        "X-Title": "SuperZeka.club Newsroom v2",
      },
      body: JSON.stringify({
        model: params.model,
        temperature: params.temperature,
        max_tokens: params.maxOutputTokens,
        // Anthropic modelleri OpenRouter'da json_object response_format'ı her zaman istemez;
        // diğer modellerde (OpenAI, DeepSeek) kesin JSON modu açılır.
        ...(params.jsonMode && !isAnthropic
          ? { response_format: { type: "json_object" } }
          : {}),
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as OpenRouterResponse;
    if (!res.ok || payload.error) {
      return {
        ok: false,
        httpStatus: res.status,
        error:
          payload.error?.message || `OpenRouter API hatası (HTTP ${res.status})`,
      };
    }

    const text = payload.choices?.[0]?.message?.content?.trim();
    if (!text) {
      return {
        ok: false,
        error: `OpenRouter (${params.model}) boş yanıt döndürdü.`,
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
    temperature = 0.4,
    maxOutputTokens = DEFAULT_MAX_OUTPUT_TOKENS,
    responseSchema,
    schema,
    fallbackSystemPrompt,
  } = options;

  const [agent, chain, openrouterKey, geminiKey] = await Promise.all([
    loadAgentPromptContext(agentSlug, fallbackSystemPrompt),
    resolveProviderChain(tier),
    getEnv("OPENROUTER_API_KEY"),
    getEnv("GEMINI_API_KEY"),
  ]);

  if (!agent.is_active) {
    throw new Error(`"${agent.name}" ajanı şu anda pasif durumda.`);
  }

  if (!openrouterKey && !geminiKey) {
    throw new Error(
      "Ne OPENROUTER_API_KEY ne de GEMINI_API_KEY ortamda tanımlı. En az bir sağlayıcı anahtarı gereklidir."
    );
  }

  const timeoutMs = tier === "writer" ? WRITER_TIMEOUT_MS : FAST_TIMEOUT_MS;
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
    };
  }

  throw new Error(
    `Tüm AI sağlayıcı katmanları başarısız (${tier}): ${attemptErrors.join(" | ")}`
  );
}
