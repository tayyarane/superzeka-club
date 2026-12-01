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
  responseSchema?: Record<string, unknown>;
  fallbackSystemPrompt?: string;
}

const DEFAULT_MAX_OUTPUT_TOKENS = 8192;
const LLM_FETCH_TIMEOUT_MS = 40_000;
const TOTAL_FALLBACK_BUDGET_MS = 75_000;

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

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const lower = err.message.toLowerCase();
  return (
    err.name === "TimeoutError" ||
    err.name === "AbortError" ||
    lower.includes("timed out") ||
    lower.includes("timeout")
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
}): Promise<{ ok: true; text: string; usedModel: string } | { ok: false; error: string }> {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(LLM_FETCH_TIMEOUT_MS),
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
        error: `OpenRouter (${params.model}) 40 sn zaman aşımına uğradı.`,
      };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : "OpenRouter ağ hatası",
    };
  }
}

async function callGeminiDirect(params: {
  apiKey: string;
  preferredModel?: string;
  fallbackModel?: string | null;
  systemPrompt: string;
  userPrompt: string;
  jsonMode: boolean;
  temperature: number;
  maxOutputTokens?: number;
  responseSchema?: Record<string, unknown>;
  startedAt: number;
}): Promise<{ ok: true; text: string; usedModel: string } | { ok: false; error: string }> {
  const liveChain = await buildLiveFallbackChain(
    params.apiKey,
    params.preferredModel && !params.preferredModel.includes("/")
      ? params.preferredModel
      : undefined
  );

  const extraFallback =
    params.fallbackModel && !params.fallbackModel.includes("/")
      ? [params.fallbackModel]
      : [];

  const chain = Array.from(new Set([...extraFallback, ...liveChain]));
  // Eğer preferredModel geçerli bir Gemini modeli ise en başta kalsın
  if (
    params.preferredModel &&
    !params.preferredModel.includes("/") &&
    chain.includes(params.preferredModel)
  ) {
    const rest = chain.filter((m) => m !== params.preferredModel);
    chain.splice(0, chain.length, params.preferredModel, ...rest);
  }

  if (chain.length === 0) {
    return {
      ok: false,
      error: "Gemini API'den kullanılabilir aktif model bulunamadı.",
    };
  }

  let lastError = "Gemini API yanıt vermedi.";

  for (let i = 0; i < chain.length; i += 1) {
    if (i > 0 && Date.now() - params.startedAt > TOTAL_FALLBACK_BUDGET_MS) {
      console.warn(
        `[ai/router] Toplam süre bütçesi (${TOTAL_FALLBACK_BUDGET_MS}ms) aşıldığı için kalan modeller atlandı.`
      );
      break;
    }

    const model = chain[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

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
        signal: AbortSignal.timeout(LLM_FETCH_TIMEOUT_MS),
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
        lastError = errMsg;
        console.warn(`[ai/router] Gemini "${model}" başarısız: ${errMsg}`);
        if (i < chain.length - 1 && shouldGeminiFallback(res.status, errMsg)) {
          continue;
        }
        return { ok: false, error: errMsg };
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
        lastError = `Gemini "${model}" boş yanıt döndürdü.`;
        if (i < chain.length - 1) continue;
        return { ok: false, error: lastError };
      }

      return { ok: true, text, usedModel: model };
    } catch (err) {
      lastError = isTimeoutError(err)
        ? `Gemini "${model}" 40 sn zaman aşımına uğradı.`
        : err instanceof Error
          ? err.message
          : "Gemini ağ hatası";
      console.warn(`[ai/router] Gemini "${model}" hata/timeout: ${lastError}`);
      if (i < chain.length - 1) continue;
    }
  }

  return { ok: false, error: lastError };
}

/**
 * Hibrit AI Model Yönlendiricisi (Gemini Direct + OpenRouter).
 * 1) Supabase'den ajanı (`agents`) ve aktif geri bildirim kurallarını (`agent_rules`) çeker.
 * 2) Aktif kuralları `[EDİTORYAL GERİ BİLDİRİM KURALLARI]` başlığıyla sistem promptuna ekler.
 * 3) `provider === 'openrouter'` ise OpenRouter'ı dener; anahtar yoksa, hata verirse veya 40sn'de
 *    dönmezse otomatik `fallback_model_id` / Gemini Direct canlı yedekleme zincirine düşer.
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

      console.warn(
        `[ai/router] OpenRouter (${agent.model_id}) başarısız: ${primary.error}. Yedek devreye alınıyor.`
      );

      // Eğer fallback_model_id de bir OpenRouter modeli ise (örn. "anthropic/...") önce onu dene
      if (
        agent.fallback_model_id &&
        agent.fallback_model_id.includes("/") &&
        Date.now() - startedAt <= TOTAL_FALLBACK_BUDGET_MS
      ) {
        const secondary = await callOpenRouter({
          apiKey: openrouterKey,
          model: agent.fallback_model_id,
          systemPrompt: finalSystemPrompt,
          userPrompt,
          jsonMode,
          temperature,
          maxOutputTokens,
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
  }

  if (geminiKey && Date.now() - startedAt <= TOTAL_FALLBACK_BUDGET_MS) {
    const geminiResult = await callGeminiDirect({
      apiKey: geminiKey,
      preferredModel: fellBackFromOpenRouter
        ? agent.fallback_model_id && !agent.fallback_model_id.includes("/")
          ? agent.fallback_model_id
          : undefined
        : agent.model_id,
      fallbackModel: agent.fallback_model_id,
      systemPrompt: finalSystemPrompt,
      userPrompt,
      jsonMode,
      temperature,
      maxOutputTokens,
      responseSchema,
      startedAt,
    });

    if (geminiResult.ok) {
      return {
        text: geminiResult.text,
        usedProvider: "gemini",
        usedModel: geminiResult.usedModel,
        agentSlug: agent.slug,
        agentName: agent.name,
        appliedRulesCount: rules.length,
        fellBackFromOpenRouter,
      };
    }

    // Gemini Direct başarısız olduysa ve fallback_model_id bir OpenRouter modeli ise onu dene
    if (
      agent.provider === "gemini" &&
      openrouterKey &&
      agent.fallback_model_id &&
      agent.fallback_model_id.includes("/") &&
      Date.now() - startedAt <= TOTAL_FALLBACK_BUDGET_MS
    ) {
      const orFallback = await callOpenRouter({
        apiKey: openrouterKey,
        model: agent.fallback_model_id,
        systemPrompt: finalSystemPrompt,
        userPrompt,
        jsonMode,
        temperature,
        maxOutputTokens,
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
    }

    throw new Error(geminiResult.error);
  }

  if (!geminiKey) {
    throw new Error(
      "Ne OPENROUTER_API_KEY ne de GEMINI_API_KEY sunucuda tanımlı. Lütfen en az bir sağlayıcı anahtarını ekleyin."
    );
  }

  throw new Error(
    "Birincil ve yedek modeller 40 sn zaman aşımı bütçesi içinde yanıt veremedi."
  );
}
