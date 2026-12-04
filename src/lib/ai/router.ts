import type { ZodType } from "zod";
import {
  DEFAULT_FAST_PRIMARY,
  DEFAULT_WRITER_FALLBACK_2,
  DEFAULT_WRITER_PRIMARY,
  runTaskLLM,
  upgradeDeprecatedGeminiModel,
  type AiProvider,
  type AiTaskTier,
} from "@/lib/ai-router";

export type { AiProvider, AiTaskTier };
export { upgradeDeprecatedGeminiModel };

export const DEFAULT_PRIMARY_MODEL = DEFAULT_FAST_PRIMARY;
export const DEFAULT_FALLBACK_MODEL = DEFAULT_WRITER_FALLBACK_2;
export const DEFAULT_EDITORIAL_MODEL = DEFAULT_WRITER_PRIMARY;

export interface RunAgentLLMOptions<T = unknown> {
  agentSlug: string;
  tier?: AiTaskTier;
  userPrompt: string;
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  responseSchema?: Record<string, unknown>;
  schema?: ZodType<T>;
  fallbackSystemPrompt?: string;
}

export interface RunAgentLLMResult<T = unknown> {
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

const FAST_AGENT_SLUGS = new Set(["arda", "kaan"]);

export async function runAgentLLM<T = unknown>(
  options: RunAgentLLMOptions<T>
): Promise<RunAgentLLMResult<T>> {
  const tier: AiTaskTier =
    options.tier ??
    (FAST_AGENT_SLUGS.has(options.agentSlug.toLowerCase()) ? "fast" : "writer");

  return runTaskLLM<T>({
    tier,
    agentSlug: options.agentSlug,
    userPrompt: options.userPrompt,
    jsonMode: options.jsonMode,
    temperature: options.temperature,
    maxOutputTokens: options.maxOutputTokens,
    responseSchema: options.responseSchema,
    schema: options.schema,
    fallbackSystemPrompt: options.fallbackSystemPrompt,
  });
}
