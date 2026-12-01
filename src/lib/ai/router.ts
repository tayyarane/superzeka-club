import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { buildLiveFallbackChain } from "@/lib/gemini-models";
import { getEnv } from "@/lib/env";

export type AiProvider = "gemini" | "openrouter";

export interface RunAgentLLMOptions {
  agentSlug: string;
  userPrompt: string;
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  disableThinking?: boolean;
  responseSchema?: Record<string, unknown>;
  fallbackSystemPrompt?: string;
}

const DEFAULT_MAX_OUTPUT_TOKENS = 8192;
const PRIMARY_FETCH_TIMEOUT_MS = 30_000;
const FALLBACK_FETCH_TIMEOUT_MS = 35_000;
const TOTAL_FALLBACK_BUDGET_MS = 85_000;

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
  model_id: string;
  fallback_model_id: string | null;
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

function isThinkingConfigUnsupportedError(httpStatus: number, message: string): boolean {
  if (httpStatus !== 400 && httpStatus !== 422) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("thinking") ||
    lower.includes("thinkingconfig") ||
    lower.includes("thinkingbudget") ||
    lower.includes("budget 0") ||
    lower.includes("unknown name") ||
    lower.includes("cannot find field")
  );
}

function shouldGeminiFallback(httpStatus: number, message: string): boolean {
  if (
    httpStatus === 408 ||
    httpStatus === 429 ||
    httpStatus === 503 ||
    httpStatus === 504 ||
    httpStatus === 404
  ) {
    return true;
  }
  const lower = message.toLowerCase();
  return (
    lower.includes("high demand") ||
    lower.includes("no longer available") ||
    lower.includes("not found") ||
    lower.includes("overloaded") ||
    lower.includes("unavailable") ||
    lower.includes("resource exhausted") ||
    lower.includes("timeout") ||
    lower.includes("deadline")
  );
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
    model_id: "",
    fallback_model_id: null,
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

    const agent: AgentRecord = {
      id: String(row.id ?? ""),
      slug: String(row.slug ?? agentSlug),
      name: String(row.name ?? agentSlug),
      provider,
      model_id: typeof row.model_id === "string" ? row.model_id.trim() : "",
      fallback_model_id:
        typeof row.fallback_model_id === "string" && row.fallback_model_id.trim()
          ? row.fallback_model_id.trim()
          : null,
      system_prompt:
        typeof row.system_prompt === "string" && row.system_prompt.trim()
          ? row.system_prompt.trim()
          : defaultAgent.system_prompt,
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
}): Promise<
  { ok: true; text: string; usedModel: string } | { ok: false; error: string; isTimeout?: boolean }
> {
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
      return { ok: false, error: msg };
    }

    const text = payload.choices?.[0]?.message?.content?.trim();
    if (!text) {
      return { ok: false, error: "OpenRouter boş içerik döndürdü." };
    }

    return { ok: true, text, usedModel: payload.model || params.model };
  } catch (err) {
    if (isTimeoutError(err)) {
      return {
        ok: false,
        isTimeout: true,
        error: `OpenRouter (${params.model}) ${timeoutSec} sn zaman aşımına uğradı.`,
      };
    }
    return {
      ok: false,
      error: getErrorMessage(err) || "OpenRouter ağ hatası",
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
  disableThinking?: boolean;
  responseSchema?: Record<string, unknown>;
  timeoutMs: number;
}): Promise<
  | { ok: true; text: string; usedModel: string }
  | { ok: false; error: string; shouldFallback: boolean; isTimeout?: boolean }
> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent`;
  const attemptStartedAt = Date.now();
  const timeoutSec = Math.round(params.timeoutMs / 1000);

  const runRequest = async (includeThinkingZero: boolean) => {
    const remainingMs = Math.max(
      5_000,
      params.timeoutMs - (Date.now() - attemptStartedAt)
    );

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
    if (includeThinkingZero) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }

    const res = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(remainingMs),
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
    return { res, payload };
  };

  try {
    let { res, payload } = await runRequest(Boolean(params.disableThinking));

    // Model thinkingConfig: { thinkingBudget: 0 } desteklemiyorsa bu alanı kaldırıp tekrar dene
    if (
      params.disableThinking &&
      (!res.ok || payload.error) &&
      isThinkingConfigUnsupportedError(
        res.status,
        payload.error?.message || ""
      )
    ) {
      console.warn(
        `[ai/router] Gemini "${params.model}" thinkingConfig desteklemedi (${payload.error?.message ?? res.status}); thinkingConfig kaldırılıp tekrar deneniyor.`
      );
      ({ res, payload } = await runRequest(false));
    }

    const errMsg =
      payload.error?.message || `Gemini API hatası (HTTP ${res.status})`;

    if (!res.ok || payload.error) {
      console.warn(`[ai/router] Gemini "${params.model}" başarısız: ${errMsg}`);
      return {
        ok: false,
        error: errMsg,
        shouldFallback: shouldGeminiFallback(res.status, errMsg),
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

    return { ok: true, text, usedModel: params.model };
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

async function callGeminiDirectChain(params: {
  apiKey: string;
  preferredModel?: string;
  excludeModels?: Set<string>;
  systemPrompt: string;
  userPrompt: string;
  jsonMode: boolean;
  temperature: number;
  maxOutputTokens?: number;
  disableThinking?: boolean;
  responseSchema?: Record<string, unknown>;
  startedAt: number;
  isFirstAttempt?: boolean;
}): Promise<{ ok: true; text: string; usedModel: string } | { ok: false; error: string }> {
  const liveChain = await buildLiveFallbackChain(
    params.apiKey,
    params.preferredModel && !params.preferredModel.includes("/")
      ? params.preferredModel
      : undefined
  );

  const chain = liveChain.filter((m) => !params.excludeModels?.has(m));
  if (chain.length === 0) {
    return {
      ok: false,
      error: "Gemini API'den kullanılabilir yedek model bulunamadı.",
    };
  }

  let lastError = "Gemini API yanıt vermedi.";

  for (let i = 0; i < chain.length; i += 1) {
    const elapsed = Date.now() - params.startedAt;
    const remainingBudget = TOTAL_FALLBACK_BUDGET_MS - elapsed;
    if (remainingBudget < 8_000) {
      console.warn(
        `[ai/router] Toplam süre bütçesi (${TOTAL_FALLBACK_BUDGET_MS}ms) dolmak üzere; kalan modeller atlandı.`
      );
      break;
    }

    const baseTimeout =
      i === 0 && params.isFirstAttempt
        ? PRIMARY_FETCH_TIMEOUT_MS
        : FALLBACK_FETCH_TIMEOUT_MS;
    const timeoutMs = Math.min(baseTimeout, remainingBudget);

    const outcome = await callSingleGeminiModel({
      apiKey: params.apiKey,
      model: chain[i],
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt,
      jsonMode: params.jsonMode,
      temperature: params.temperature,
      maxOutputTokens: params.maxOutputTokens,
      disableThinking: params.disableThinking,
      responseSchema: params.responseSchema,
      timeoutMs,
    });

    if (outcome.ok) {
      return outcome;
    }

    lastError = outcome.error;
    if (!outcome.shouldFallback && !outcome.isTimeout) {
      return { ok: false, error: lastError };
    }
  }

  return { ok: false, error: lastError };
}

/**
 * Hibrit AI Model Yönlendiricisi (Gemini Direct + OpenRouter).
 * 1) Supabase'den ajanı (`agents`) ve aktif geri bildirim kurallarını (`agent_rules`) çeker.
 * 2) Aktif kuralları `[EDİTORYAL GERİ BİLDİRİM KURALLARI]` başlığıyla sistem promptuna ekler.
 * 3) Birincil model 30 sn içinde dönmezse (TimeoutError / AbortError) veya hata verirse
 *    Cloudflare 100 sn sınırının altında kalacak şekilde otomatik `fallback_model_id`'ye (35 sn) geçer.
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
    disableThinking = false,
    responseSchema,
    fallbackSystemPrompt,
  } = options;

  const startedAt = Date.now();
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

  let fellBackFromOpenRouter = false;
  let lastError = "LLM yanıt veremedi.";
  const triedGeminiModels = new Set<string>();

  if (agent.provider === "openrouter") {
    if (openrouterKey && agent.model_id) {
      const primary = await callOpenRouter({
        apiKey: openrouterKey,
        model: agent.model_id,
        systemPrompt: finalSystemPrompt,
        userPrompt,
        jsonMode,
        temperature,
        maxOutputTokens,
        timeoutMs: PRIMARY_FETCH_TIMEOUT_MS,
      });

      if (primary.ok) {
        return {
          text: primary.text,
          usedProvider: "openrouter",
          usedModel: primary.usedModel,
          agentSlug: agent.slug,
          agentName: agent.name,
          appliedRulesCount: rules.length,
          fellBackFromOpenRouter: false,
        };
      }

      lastError = primary.error;
      console.warn(
        `[ai/router] OpenRouter (${agent.model_id}) başarısız: ${primary.error}. Yedek (${agent.fallback_model_id ?? "Gemini Direct"}) devreye alınıyor.`
      );

      // Eğer fallback_model_id de bir OpenRouter modeli ise (örn. "anthropic/...") önce onu 35sn ile dene
      if (
        agent.fallback_model_id &&
        agent.fallback_model_id.includes("/") &&
        agent.fallback_model_id !== agent.model_id
      ) {
        const secondary = await callOpenRouter({
          apiKey: openrouterKey,
          model: agent.fallback_model_id,
          systemPrompt: finalSystemPrompt,
          userPrompt,
          jsonMode,
          temperature,
          maxOutputTokens,
          timeoutMs: FALLBACK_FETCH_TIMEOUT_MS,
        });

        if (secondary.ok) {
          return {
            text: secondary.text,
            usedProvider: "openrouter",
            usedModel: secondary.usedModel,
            agentSlug: agent.slug,
            agentName: agent.name,
            appliedRulesCount: rules.length,
            fellBackFromOpenRouter: false,
          };
        }
        lastError = secondary.error;
        console.warn(
          `[ai/router] OpenRouter yedek (${agent.fallback_model_id}) başarısız: ${secondary.error}. Gemini Direct fallback'ine geçiliyor.`
        );
      }

      fellBackFromOpenRouter = true;
    } else {
      console.warn(
        `[ai/router] "${agent.name}" için OPENROUTER_API_KEY tanımlı değil; Gemini Direct fallback'ine geçiliyor.`
      );
      fellBackFromOpenRouter = true;
    }
  } else {
    // agent.provider === "gemini"
    // 1) Birincil Gemini modelini 30 sn zaman aşımıyla dene
    if (geminiKey && agent.model_id && !agent.model_id.includes("/")) {
      triedGeminiModels.add(agent.model_id);
      const primary = await callSingleGeminiModel({
        apiKey: geminiKey,
        model: agent.model_id,
        systemPrompt: finalSystemPrompt,
        userPrompt,
        jsonMode,
        temperature,
        maxOutputTokens,
        disableThinking,
        responseSchema,
        timeoutMs: PRIMARY_FETCH_TIMEOUT_MS,
      });

      if (primary.ok) {
        return {
          text: primary.text,
          usedProvider: "gemini",
          usedModel: primary.usedModel,
          agentSlug: agent.slug,
          agentName: agent.name,
          appliedRulesCount: rules.length,
          fellBackFromOpenRouter: false,
        };
      }

      lastError = primary.error;
      console.warn(
        `[ai/router] Birincil Gemini (${agent.model_id}) başarısız: ${primary.error}. Yedek (${agent.fallback_model_id ?? "canlı zincir"}) devreye alınıyor.`
      );

      // 2) Birincil başarısız/timeout olduysa mutlaka açıkça tanımlı fallback_model_id'ye 35 sn ile geç
      if (agent.fallback_model_id && agent.fallback_model_id !== agent.model_id) {
        if (agent.fallback_model_id.includes("/")) {
          if (openrouterKey) {
            const orFallback = await callOpenRouter({
              apiKey: openrouterKey,
              model: agent.fallback_model_id,
              systemPrompt: finalSystemPrompt,
              userPrompt,
              jsonMode,
              temperature,
              maxOutputTokens,
              timeoutMs: FALLBACK_FETCH_TIMEOUT_MS,
            });
            if (orFallback.ok) {
              return {
                text: orFallback.text,
                usedProvider: "openrouter",
                usedModel: orFallback.usedModel,
                agentSlug: agent.slug,
                agentName: agent.name,
                appliedRulesCount: rules.length,
                fellBackFromOpenRouter: false,
              };
            }
            lastError = orFallback.error;
            console.warn(
              `[ai/router] OpenRouter yedek (${agent.fallback_model_id}) başarısız: ${orFallback.error}.`
            );
          }
        } else {
          triedGeminiModels.add(agent.fallback_model_id);
          const geminiFallback = await callSingleGeminiModel({
            apiKey: geminiKey,
            model: agent.fallback_model_id,
            systemPrompt: finalSystemPrompt,
            userPrompt,
            jsonMode,
            temperature,
            maxOutputTokens,
            disableThinking,
            responseSchema,
            timeoutMs: FALLBACK_FETCH_TIMEOUT_MS,
          });
          if (geminiFallback.ok) {
            return {
              text: geminiFallback.text,
              usedProvider: "gemini",
              usedModel: geminiFallback.usedModel,
              agentSlug: agent.slug,
              agentName: agent.name,
              appliedRulesCount: rules.length,
              fellBackFromOpenRouter: false,
            };
          }
          lastError = geminiFallback.error;
          console.warn(
            `[ai/router] Gemini yedek (${agent.fallback_model_id}) başarısız: ${geminiFallback.error}.`
          );
        }
      }
    }
  }

  // OpenRouter'dan Gemini fallback_model_id'ye düşüyorsa önce doğrudan fallback_model_id'yi 35 sn ile dene
  if (
    fellBackFromOpenRouter &&
    geminiKey &&
    agent.fallback_model_id &&
    !agent.fallback_model_id.includes("/") &&
    !triedGeminiModels.has(agent.fallback_model_id)
  ) {
    triedGeminiModels.add(agent.fallback_model_id);
    const explicitGeminiFallback = await callSingleGeminiModel({
      apiKey: geminiKey,
      model: agent.fallback_model_id,
      systemPrompt: finalSystemPrompt,
      userPrompt,
      jsonMode,
      temperature,
      maxOutputTokens,
      disableThinking,
      responseSchema,
      timeoutMs: FALLBACK_FETCH_TIMEOUT_MS,
    });

    if (explicitGeminiFallback.ok) {
      return {
        text: explicitGeminiFallback.text,
        usedProvider: "gemini",
        usedModel: explicitGeminiFallback.usedModel,
        agentSlug: agent.slug,
        agentName: agent.name,
        appliedRulesCount: rules.length,
        fellBackFromOpenRouter,
      };
    }
    lastError = explicitGeminiFallback.error;
  }

  // Son çare: Süre bütçesi kalmışsa canlı Gemini yedekleme zincirini dene
  if (geminiKey && Date.now() - startedAt < TOTAL_FALLBACK_BUDGET_MS - 8_000) {
    const chainResult = await callGeminiDirectChain({
      apiKey: geminiKey,
      preferredModel: fellBackFromOpenRouter ? undefined : agent.model_id,
      excludeModels: triedGeminiModels,
      systemPrompt: finalSystemPrompt,
      userPrompt,
      jsonMode,
      temperature,
      maxOutputTokens,
      disableThinking,
      responseSchema,
      startedAt,
      isFirstAttempt: triedGeminiModels.size === 0 && !fellBackFromOpenRouter,
    });

    if (chainResult.ok) {
      return {
        text: chainResult.text,
        usedProvider: "gemini",
        usedModel: chainResult.usedModel,
        agentSlug: agent.slug,
        agentName: agent.name,
        appliedRulesCount: rules.length,
        fellBackFromOpenRouter,
      };
    }

    lastError = chainResult.error || lastError;
  }

  if (!geminiKey && !openrouterKey) {
    throw new Error(
      "Ne OPENROUTER_API_KEY ne de GEMINI_API_KEY sunucuda tanımlı. Lütfen en az bir sağlayıcı anahtarını ekleyin."
    );
  }

  throw new Error(lastError);
}
