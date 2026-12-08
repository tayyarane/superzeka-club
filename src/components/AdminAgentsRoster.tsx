"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BRAND_AGENT_COUNT_LABEL } from "@/lib/brand-constants";
import {
  AlertCircle,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronUp,
  Cpu,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";

export interface AgentRuleItem {
  id: string;
  agent_id: string;
  rule_text: string;
  is_active: boolean;
  created_at: string | null;
}

export interface AgentItem {
  id: string;
  slug: string;
  name: string;
  role: string;
  desk: string;
  avatar_url?: string;
  provider: "gemini" | "openrouter" | "deepseek" | "cloudflare";
  model_id: string;
  fallback_model_id: string;
  temperature: number;
  system_prompt: string;
  is_active: boolean;
  active_rules_count: number;
  rules: AgentRuleItem[];
}

interface LiveGeminiModel {
  id: string;
  displayName: string;
}

interface AdminAgentsRosterProps {
  geminiConfigured: boolean;
  openrouterConfigured: boolean;
  deepseekConfigured?: boolean;
  onToast: (kind: "ok" | "err", text: string) => void;
  onCountChange?: (count: number) => void;
}

const DEEPSEEK_DIRECT_MODELS = [
  { id: "deepseek-flash", label: "DeepSeek Direct • DeepSeek Flash (Hızlı / Ekonomik)" },
  { id: "deepseek-v4-pro", label: "DeepSeek Direct • DeepSeek V4 Pro (Yazar Yedeği)" },
  { id: "deepseek-chat", label: "DeepSeek Direct • DeepSeek Chat" },
  { id: "deepseek-reasoner", label: "DeepSeek Direct • DeepSeek Reasoner" },
] as const;

const OPENROUTER_POPULAR_MODELS = [
  { id: "anthropic/claude-sonnet-5.5", label: "Anthropic • Claude Sonnet 5.5 (Yazarlar & Ece)" },
  { id: "openai/gpt-6-luna", label: "OpenAI • GPT-6 Luna (Arda Denetçi)" },
  { id: "openai/gpt-4o", label: "OpenAI • GPT-4o" },
  { id: "openai/gpt-4o-mini", label: "OpenAI • GPT-4o Mini" },
  { id: "anthropic/claude-3.7-sonnet", label: "Anthropic • Claude 3.7 Sonnet" },
  { id: "deepseek/deepseek-r1", label: "DeepSeek • R1 (OpenRouter)" },
  { id: "google/gemini-3.8-flash", label: "Google • Gemini 3.8 Flash" },
  { id: "meta-llama/llama-4-maverick", label: "Meta • Llama 4 Maverick" },
  { id: "x-ai/grok-3", label: "xAI • Grok 3" },
  { id: "perplexity/sonar-pro", label: "Perplexity • Sonar Pro" },
  { id: "qwen/qwen3-235b-a22b", label: "Qwen • Qwen3 235B" },
] as const;

const CLOUDFLARE_IMAGE_MODELS = [
  {
    id: "@cf/black-forest-labs/flux-1-schnell",
    label: "Cloudflare Workers AI • FLUX.1 Schnell (Ücretsiz • Önerilen)",
  },
  {
    id: "@cf/stabilityai/stable-diffusion-xl-base-1.0",
    label: "Cloudflare Workers AI • SDXL Base 1.0",
  },
  {
    id: "@cf/bytedance/stable-diffusion-xl-lightning",
    label: "Cloudflare Workers AI • SDXL Lightning",
  },
] as const;

const OPENROUTER_IMAGE_MODELS = [
  {
    id: "google/gemini-2.5-flash-image",
    label: "Google • Gemini 2.5 Flash Image (Önerilen)",
  },
  {
    id: "black-forest-labs/flux.2-pro",
    label: "Black Forest Labs • FLUX.2 Pro",
  },
  {
    id: "black-forest-labs/flux.2-flex",
    label: "Black Forest Labs • FLUX.2 Flex",
  },
  {
    id: "openai/gpt-image-1",
    label: "OpenAI • GPT Image 1",
  },
] as const;

function getAgentInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SZ";
  if (parts.length === 1) return parts[0].slice(0, 1).toLocaleUpperCase("tr-TR");
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toLocaleUpperCase("tr-TR");
}

const CUSTOM_SENTINEL = "__custom__";

// 12 ana editoryal ajanın kanonik sıralaması
const CANONICAL_ORDER = [
  "kaan",
  "kerem",
  "arda",
  "defne",
  "mert",
  "selin",
  "tarik",
  "tarık",
  "emre",
  "zeynep",
  "ipek",
  "ece",
  "bora",
];

function sortAgentsByRoster(list: AgentItem[]): AgentItem[] {
  return [...list].sort((a, b) => {
    const aKey = a.slug.toLowerCase();
    const bKey = b.slug.toLowerCase();
    const ai = CANONICAL_ORDER.findIndex(
      (k) => aKey.includes(k) || a.name.toLowerCase().includes(k)
    );
    const bi = CANONICAL_ORDER.findIndex(
      (k) => bKey.includes(k) || b.name.toLowerCase().includes(k)
    );
    const rankA = ai === -1 ? 99 : ai;
    const rankB = bi === -1 ? 99 : bi;
    if (rankA !== rankB) return rankA - rankB;
    return a.name.localeCompare(b.name, "tr-TR");
  });
}

export function AdminAgentsRoster({
  geminiConfigured,
  openrouterConfigured,
  deepseekConfigured = false,
  onToast,
  onCountChange,
}: AdminAgentsRosterProps) {
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [liveDeepseekConfigured, setLiveDeepseekConfigured] = useState(deepseekConfigured);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [geminiModels, setGeminiModels] = useState<LiveGeminiModel[]>([]);
  const [loadingGemini, setLoadingGemini] = useState(false);

  // İpek ile toplu eksik / tüm stüdyo avatar üretimi state'leri (tek seferde 1 ajan)
  const [generatingAvatars, setGeneratingAvatars] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState<string | null>(null);
  const [studioPanelOpen, setStudioPanelOpen] = useState(false);
  const [seasonTheme, setSeasonTheme] = useState("");
  const stopAvatarLoopRef = useRef(false);

  // Kart bazlı düzenleme & genişletme state'leri
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        provider: "gemini" | "openrouter" | "deepseek" | "cloudflare";
        model_id: string;
        useCustomModel: boolean;
        fallback_model_id: string;
        temperature: number;
        system_prompt: string;
        is_active: boolean;
      }
    >
  >({});
  const [expandedPromptIds, setExpandedPromptIds] = useState<Record<string, boolean>>({});
  const [newRuleInputs, setNewRuleInputs] = useState<Record<string, string>>({});
  const [savingAgentId, setSavingAgentId] = useState<string | null>(null);
  const [busyRuleKey, setBusyRuleKey] = useState<string | null>(null);

  const syncDraftsFromAgents = useCallback(
    (list: AgentItem[], liveGem: LiveGeminiModel[]) => {
      const next: typeof drafts = {};
      for (const a of list) {
        const isImageAgent = a.slug.toLowerCase() === "ipek";
        const knownList =
          a.provider === "cloudflare"
            ? CLOUDFLARE_IMAGE_MODELS.map((m) => m.id as string)
            : a.provider === "deepseek"
              ? DEEPSEEK_DIRECT_MODELS.map((m) => m.id as string)
              : a.provider === "openrouter"
                ? (isImageAgent
                    ? OPENROUTER_IMAGE_MODELS
                    : OPENROUTER_POPULAR_MODELS
                  ).map((m) => m.id as string)
                : liveGem.map((m) => m.id);
        const isKnown = a.model_id ? knownList.includes(a.model_id) : true;
        next[a.id] = {
          provider: a.provider,
          model_id: a.model_id,
          useCustomModel: Boolean(a.model_id && knownList.length > 0 && !isKnown),
          fallback_model_id: a.fallback_model_id,
          temperature:
            typeof a.temperature === "number" && Number.isFinite(a.temperature)
              ? a.temperature
              : 0.35,
          system_prompt: a.system_prompt,
          is_active: a.is_active,
        };
      }
      setDrafts(next);
    },
    []
  );

  const loadRoster = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [agentsRes, modelsRes] = await Promise.all([
        fetch("/api/admin/agents", { cache: "no-store" }),
        geminiConfigured
          ? fetch("/api/admin/agent/models", { cache: "no-store" })
          : Promise.resolve(null),
      ]);

      let liveGem: LiveGeminiModel[] = [];
      if (modelsRes && modelsRes.ok) {
        const mj = (await modelsRes.json()) as {
          models?: LiveGeminiModel[];
        };
        liveGem = mj.models ?? [];
        setGeminiModels(liveGem);
      }

      const aj = (await agentsRes.json()) as {
        agents?: AgentItem[];
        providers?: { deepseek?: boolean };
        error?: string;
      };
      if (!agentsRes.ok) {
        setError(aj.error ?? "Ajan kadrosu yüklenemedi.");
        return;
      }

      if (typeof aj.providers?.deepseek === "boolean") {
        setLiveDeepseekConfigured(aj.providers.deepseek);
      }

      const sorted = sortAgentsByRoster(aj.agents ?? []);
      setAgents(sorted);
      onCountChange?.(sorted.length);
      syncDraftsFromAgents(sorted, liveGem);
    } catch {
      setError("Ajan kadrosu alınırken ağ hatası oluştu.");
    } finally {
      setLoading(false);
    }
  }, [geminiConfigured, onCountChange, syncDraftsFromAgents]);

  useEffect(() => {
    void loadRoster();
    return () => {
      stopAvatarLoopRef.current = true;
    };
  }, [loadRoster]);

  const refreshGeminiModels = async () => {
    if (!geminiConfigured || loadingGemini) return;
    setLoadingGemini(true);
    try {
      const res = await fetch("/api/admin/agent/models?refresh=1", {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        models?: LiveGeminiModel[];
      };
      if (res.ok && json.models) {
        setGeminiModels(json.models);
        onToast("ok", `${json.models.length} canlı Gemini modeli yenilendi.`);
      }
    } finally {
      setLoadingGemini(false);
    }
  };

  const missingAvatarAgents = agents.filter(
    (a) => !(typeof a.avatar_url === "string" && a.avatar_url.trim().length > 0)
  );

  const runAvatarGenerationBatch = async (options: {
    force: boolean;
    theme?: string;
  }) => {
    if (generatingAvatars) {
      stopAvatarLoopRef.current = true;
      setAvatarProgress("Mevcut ajan tamamlandıktan sonra durduruluyor...");
      return;
    }

    const targets = options.force
      ? agents
      : agents.filter(
          (a) => !(typeof a.avatar_url === "string" && a.avatar_url.trim().length > 0)
        );
    if (targets.length === 0) {
      onToast("ok", "Tüm ajanların avatarı zaten üretilmiş.");
      return;
    }

    const cleanTheme = (options.theme ?? "").trim();
    stopAvatarLoopRef.current = false;
    setGeneratingAvatars(true);
    setError(null);

    let generatedCount = 0;
    let failedCount = 0;

    try {
      for (let i = 0; i < targets.length; i += 1) {
        if (stopAvatarLoopRef.current) break;
        const target = targets[i];
        setAvatarProgress(
          `İpek stüdyoda çekiyor: ${target.name} (${i + 1}/${targets.length})${
            cleanTheme ? ` • Tema: "${cleanTheme.slice(0, 42)}"` : ""
          }...`
        );

        try {
          const res = await fetch("/api/admin/agents/generate-avatars", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              agentId: target.id,
              force: options.force,
              seasonTheme: cleanTheme || undefined,
            }),
          });
          const json = (await res.json().catch(() => ({}))) as {
            status?: string;
            agent?: { id: string; avatar_url: string };
            error?: string;
          };

          if (!res.ok || !json.agent?.avatar_url) {
            failedCount += 1;
            const errMsg = json.error ?? `${target.name} için avatar üretilemedi.`;
            setError(errMsg);
            onToast("err", errMsg);
            continue;
          }

          const newAvatarUrl = json.agent.avatar_url;
          generatedCount += 1;
          setAgents((prev) =>
            prev.map((a) =>
              a.id === target.id ? { ...a, avatar_url: newAvatarUrl } : a
            )
          );
        } catch {
          failedCount += 1;
          onToast("err", `${target.name} avatar isteğinde ağ hatası oluştu.`);
        }
      }

      if (stopAvatarLoopRef.current) {
        onToast(
          "ok",
          `Avatar üretimi durduruldu (${generatedCount} üretildi${
            failedCount > 0 ? `, ${failedCount} hatalı` : ""
          }).`
        );
      } else if (generatedCount > 0) {
        onToast(
          "ok",
          `İpek ${generatedCount} ekip avatarını ${
            options.force ? "tek stüdyoda yeniledi" : "üretti"
          }${failedCount > 0 ? ` (${failedCount} hatalı)` : ""}.`
        );
      }
    } finally {
      setGeneratingAvatars(false);
      setAvatarProgress(null);
      stopAvatarLoopRef.current = false;
    }
  };

  const handleGenerateMissingAvatars = async () => {
    await runAvatarGenerationBatch({ force: false });
  };

  const handleRegenerateAllStudioAvatars = async () => {
    await runAvatarGenerationBatch({ force: true, theme: seasonTheme });
  };

  const updateDraft = (
    agentId: string,
    patch: Partial<(typeof drafts)[string]>
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [agentId]: {
        ...prev[agentId],
        ...patch,
      },
    }));
  };

  const handleSaveAgent = async (agent: AgentItem) => {
    const draft = drafts[agent.id];
    if (!draft || savingAgentId) return;
    setSavingAgentId(agent.id);

    try {
      const res = await fetch(`/api/admin/agents/${encodeURIComponent(agent.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: draft.provider,
          model_id: draft.model_id.trim(),
          fallback_model_id: draft.fallback_model_id.trim(),
          temperature: draft.temperature,
          system_prompt: draft.system_prompt,
          is_active: draft.is_active,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        onToast("err", json.error ?? `${agent.name} güncellenemedi.`);
        return;
      }

      setAgents((prev) =>
        prev.map((a) =>
          a.id === agent.id
            ? {
                ...a,
                provider: draft.provider,
                model_id: draft.model_id.trim(),
                fallback_model_id: draft.fallback_model_id.trim(),
                temperature: draft.temperature,
                system_prompt: draft.system_prompt,
                is_active: draft.is_active,
              }
            : a
        )
      );
      onToast("ok", `${agent.name} ayarları kaydedildi.`);
    } catch {
      onToast("err", "Ajan kaydedilirken bağlantı hatası oluştu.");
    } finally {
      setSavingAgentId(null);
    }
  };

  const handleQuickToggleActive = async (agent: AgentItem) => {
    const draft = drafts[agent.id];
    const nextActive = !(draft?.is_active ?? agent.is_active);
    updateDraft(agent.id, { is_active: nextActive });

    try {
      const res = await fetch(`/api/admin/agents/${encodeURIComponent(agent.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: nextActive }),
      });
      if (!res.ok) {
        updateDraft(agent.id, { is_active: !nextActive });
        onToast("err", `${agent.name} durumu değiştirilemedi.`);
        return;
      }
      setAgents((prev) =>
        prev.map((a) => (a.id === agent.id ? { ...a, is_active: nextActive } : a))
      );
      onToast("ok", `${agent.name} ${nextActive ? "aktif" : "pasif"} yapıldı.`);
    } catch {
      updateDraft(agent.id, { is_active: !nextActive });
      onToast("err", "Durum güncellenemedi.");
    }
  };

  const handleAddRule = async (agent: AgentItem) => {
    const text = (newRuleInputs[agent.id] ?? "").trim();
    if (!text || busyRuleKey) return;
    setBusyRuleKey(`add-${agent.id}`);

    try {
      const res = await fetch(
        `/api/admin/agents/${encodeURIComponent(agent.id)}/rules`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rule_text: text, is_active: true }),
        }
      );
      const json = (await res.json()) as { rule?: AgentRuleItem; error?: string };
      if (!res.ok || !json.rule) {
        onToast("err", json.error ?? "Kural eklenemedi.");
        return;
      }

      const added = json.rule;
      setAgents((prev) =>
        prev.map((a) => {
          if (a.id !== agent.id) return a;
          const nextRules = [added, ...a.rules];
          return {
            ...a,
            rules: nextRules,
            active_rules_count: nextRules.filter((r) => r.is_active).length,
          };
        })
      );
      setNewRuleInputs((prev) => ({ ...prev, [agent.id]: "" }));
      onToast("ok", `${agent.name} için yeni geri bildirim kuralı eklendi.`);
    } catch {
      onToast("err", "Kural eklenirken ağ hatası oluştu.");
    } finally {
      setBusyRuleKey(null);
    }
  };

  const handleToggleRule = async (agent: AgentItem, rule: AgentRuleItem) => {
    const nextActive = !rule.is_active;
    setBusyRuleKey(`toggle-${rule.id}`);

    try {
      const res = await fetch(
        `/api/admin/agents/${encodeURIComponent(agent.id)}/rules`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ruleId: rule.id, is_active: nextActive }),
        }
      );
      if (!res.ok) {
        onToast("err", "Kural durumu güncellenemedi.");
        return;
      }

      setAgents((prev) =>
        prev.map((a) => {
          if (a.id !== agent.id) return a;
          const nextRules = a.rules.map((r) =>
            r.id === rule.id ? { ...r, is_active: nextActive } : r
          );
          return {
            ...a,
            rules: nextRules,
            active_rules_count: nextRules.filter((r) => r.is_active).length,
          };
        })
      );
    } catch {
      onToast("err", "Kural güncellenirken ağ hatası oluştu.");
    } finally {
      setBusyRuleKey(null);
    }
  };

  const handleDeleteRule = async (agent: AgentItem, rule: AgentRuleItem) => {
    setBusyRuleKey(`del-${rule.id}`);
    try {
      const res = await fetch(
        `/api/admin/agents/${encodeURIComponent(agent.id)}/rules?ruleId=${encodeURIComponent(
          rule.id
        )}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        onToast("err", "Kural silinemedi.");
        return;
      }

      setAgents((prev) =>
        prev.map((a) => {
          if (a.id !== agent.id) return a;
          const nextRules = a.rules.filter((r) => r.id !== rule.id);
          return {
            ...a,
            rules: nextRules,
            active_rules_count: nextRules.filter((r) => r.is_active).length,
          };
        })
      );
      onToast("ok", "Kural silindi.");
    } catch {
      onToast("err", "Kural silinirken hata oluştu.");
    } finally {
      setBusyRuleKey(null);
    }
  };

  return (
    <section>
      {/* Üst Durum & Sağlayıcı Telemetri Şeridi */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] px-6 py-4">
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10.5px] uppercase tracking-wider">
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <Bot className="h-4 w-4 text-[var(--accent)]" />
            <span>AJAN KADROSU ({agents.length})</span>
          </span>
          <span className="text-[var(--text-muted)]">•</span>
          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span
              className={`h-2 w-2 rounded-full ${
                geminiConfigured ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            Gemini Direct
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span
              className={`h-2 w-2 rounded-full ${
                openrouterConfigured ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            OpenRouter {openrouterConfigured ? "Aktif" : "(Fallback: Gemini)"}
          </span>
          {liveDeepseekConfigured ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              DEEPSEEK DİRECT
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              DeepSeek Direct (Key Yok)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!generatingAvatars && missingAvatarAgents.length === 0}
            onClick={() => void handleGenerateMissingAvatars()}
            className={`inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50 ${
              generatingAvatars
                ? "bg-red-600 text-white hover:bg-red-700"
                : "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
            }`}
          >
            {generatingAvatars ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                <span>Durdur</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3 w-3" />
                <span>
                  Eksik Avatarları Üret (İpek)
                  {missingAvatarAgents.length > 0
                    ? ` • ${missingAvatarAgents.length}`
                    : ""}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={agents.length === 0}
            onClick={() => {
              if (generatingAvatars) {
                void handleRegenerateAllStudioAvatars();
              } else {
                setStudioPanelOpen((prev) => !prev);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50 ${
              studioPanelOpen
                ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                : "border-[var(--grid-line-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            }`}
          >
            <RefreshCw className={`h-3 w-3 ${generatingAvatars ? "animate-spin" : ""}`} />
            <span>Tüm Avatarları Yenile (Stüdyo)</span>
          </button>

          <button
            type="button"
            disabled={loadingGemini || !geminiConfigured}
            onClick={() => void refreshGeminiModels()}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loadingGemini ? "animate-spin" : ""}`} />
            <span>Gemini Modellerini Yenile</span>
          </button>

          <button
            type="button"
            disabled={loading || generatingAvatars}
            onClick={() => void loadRoster()}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--text-primary)] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            <span>Kadroyu Yenile</span>
          </button>
        </div>
      </div>

      {studioPanelOpen && (
        <div className="border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex-1">
              <label
                htmlFor="studio-season-theme"
                className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]"
              >
                TEK STÜDYO 12 AVATAR YENİLEME • SEZON / TEMA (OPSİYONEL)
              </label>
              <input
                id="studio-season-theme"
                type="text"
                disabled={generatingAvatars}
                value={seasonTheme}
                onChange={(e) => setSeasonTheme(e.target.value)}
                placeholder='Boş bırakırsanız kilitli standart traverten stüdyo kullanılır (örn. "Yılbaşı özel sıcak kış ışığı ve koyu kaşmir kazak")'
                className="mt-1.5 w-full border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
              />
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={agents.length === 0}
                onClick={() => void handleRegenerateAllStudioAvatars()}
                className={`inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50 ${
                  generatingAvatars
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white"
                }`}
              >
                {generatingAvatars ? (
                  <>
                    <Square className="h-3 w-3 fill-current" />
                    <span>Durdur</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{agents.length} Avatarı Stüdyoda Yenile</span>
                  </>
                )}
              </button>
              {!generatingAvatars && (
                <button
                  type="button"
                  onClick={() => setStudioPanelOpen(false)}
                  className="rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Kapat
                </button>
              )}
            </div>
          </div>
          <p className="mt-2 font-mono text-[10px] text-[var(--text-muted)]">
            Her ajan sırayla tek tek üretilir (Cloudflare timeout dostu). Mevcut avatarların üzerine
            yazılır (`force: true`) ve tüm kadro tek sahne/ışık standardında güncellenir.
          </p>
        </div>
      )}

      {avatarProgress && (
        <div className="flex items-center gap-2 border-b border-[var(--grid-line)] bg-[var(--accent-soft)] px-6 py-2.5 font-mono text-xs text-[var(--accent)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
          <span>{avatarProgress}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 border-b border-[var(--grid-line)] bg-red-500/10 px-6 py-3.5 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && agents.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-20 font-mono text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
          <span>Ajan kadrosu ve kurallar yükleniyor...</span>
        </div>
      ) : agents.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="font-display text-lg font-bold">
            Supabase `agents` tablosunda henüz ajan kaydı yok
          </p>
          <p className="mt-1.5 max-w-lg mx-auto text-sm text-[var(--text-secondary)]">
            {BRAND_AGENT_COUNT_LABEL} (Kaan, Kerem, Arda, Defne, Mert, Selin, Tarık, Emre, Zeynep,
            İpek, Ece, Bora) Supabase `agents` tablosuna eklediğinizde kartlar burada otomatik
            listelenir.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2">
          {agents.map((agent, idx) => {
            const draft = drafts[agent.id] ?? {
              provider: agent.provider,
              model_id: agent.model_id,
              useCustomModel: false,
              fallback_model_id: agent.fallback_model_id,
              temperature:
                typeof agent.temperature === "number" && Number.isFinite(agent.temperature)
                  ? agent.temperature
                  : 0.35,
              system_prompt: agent.system_prompt,
              is_active: agent.is_active,
            };
            const isSaving = savingAgentId === agent.id;
            const promptExpanded = Boolean(expandedPromptIds[agent.id]);

            const isDirty =
              draft.provider !== agent.provider ||
              draft.model_id !== agent.model_id ||
              draft.fallback_model_id !== agent.fallback_model_id ||
              Math.abs(draft.temperature - (agent.temperature ?? 0.35)) > 0.001 ||
              draft.system_prompt !== agent.system_prompt ||
              draft.is_active !== agent.is_active;

            const isImageAgent = agent.slug.toLowerCase() === "ipek";
            const modelOptions =
              draft.provider === "cloudflare"
                ? CLOUDFLARE_IMAGE_MODELS.map((m) => ({
                    id: m.id as string,
                    label: `🎨 ${m.label}`,
                  }))
                : draft.provider === "deepseek"
                  ? DEEPSEEK_DIRECT_MODELS.map((m) => ({
                      id: m.id as string,
                      label: m.label,
                    }))
                  : draft.provider === "openrouter"
                    ? [
                        ...(isImageAgent
                          ? OPENROUTER_IMAGE_MODELS.map((m) => ({
                              id: m.id as string,
                              label: `🎨 ${m.label}`,
                            }))
                          : []),
                        ...(isImageAgent
                          ? []
                          : OPENROUTER_POPULAR_MODELS.map((m) => ({
                              id: m.id as string,
                              label: m.label,
                            }))),
                      ]
                    : geminiModels.map((m) => ({ id: m.id, label: m.id }));

            return (
              <article
                key={agent.id}
                className={`flex flex-col justify-between border-b border-[var(--grid-line)] p-6 sm:p-7 ${
                  idx % 2 === 1 ? "lg:border-l border-[var(--grid-line)]" : ""
                } ${!draft.is_active ? "opacity-75" : ""}`}
              >
                <div className="space-y-5">
                  {/* Kart Başlığı: Ajan Avatar + Kimlik + Aktif/Pasif Anahtarı */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--grid-line)] pb-4">
                    <div className="flex items-start gap-3.5">
                      {agent.avatar_url ? (
                        <img
                          src={agent.avatar_url}
                          alt={agent.name}
                          className="h-12 w-12 shrink-0 rounded-full border border-[var(--grid-line-strong)] object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[var(--accent)]/40 bg-[var(--text-primary)] font-display text-sm font-bold tracking-wider text-[var(--bg-canvas)]"
                        >
                          {getAgentInitials(agent.name)}
                        </span>
                      )}

                      <div>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
                          <span className="font-bold text-[var(--accent)]">
                            @{agent.slug}
                          </span>
                          {agent.desk && (
                            <>
                              <span className="text-[var(--text-muted)]">•</span>
                              <span className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                                {agent.desk}
                              </span>
                            </>
                          )}
                          <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[var(--text-muted)]">
                            {agent.active_rules_count} Aktif Kural
                          </span>
                          <span className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                            Temp {draft.temperature.toFixed(2)}
                          </span>
                        </div>
                        <h3 className="mt-1.5 font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
                          {agent.name}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)]">{agent.role}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleQuickToggleActive(agent)}
                        className={`rounded-[2px] border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                          draft.is_active
                            ? "border-emerald-600/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                            : "border-[var(--grid-line)] bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                        }`}
                      >
                        {draft.is_active ? "Aktif" : "Pasif"}
                      </button>

                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveAgent(agent)}
                        className={`inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-60 ${
                          isDirty
                            ? "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
                            : "bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white"
                        }`}
                      >
                        {isSaving ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Save className="h-3 w-3" />
                        )}
                        <span>{isDirty ? "Kaydet*" : "Kaydet"}</span>
                      </button>
                    </div>
                  </div>

                  {/* Sağlayıcı Seçici: İpek için Gemini Direct | Cloudflare AI | OpenRouter; diğerleri için Gemini Direct | DeepSeek Direct | OpenRouter */}
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                      Model Sağlayıcısı
                    </label>
                    <div className="grid grid-cols-3 border border-[var(--grid-line)] bg-[var(--bg-surface)] p-1">
                      <button
                        type="button"
                        onClick={() => {
                          const nextDefault = isImageAgent
                            ? "gemini-3.1-flash-lite-image"
                            : (geminiModels[0]?.id ?? "gemini-3.8-flash");
                          updateDraft(agent.id, {
                            provider: "gemini",
                            model_id:
                              draft.model_id.includes("/") || draft.model_id.startsWith("deepseek-")
                                ? nextDefault
                                : draft.model_id || nextDefault,
                            useCustomModel: false,
                          });
                        }}
                        className={`py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                          draft.provider === "gemini"
                            ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        Gemini Direct
                      </button>

                      {isImageAgent ? (
                        <button
                          type="button"
                          onClick={() => {
                            const nextDefault = CLOUDFLARE_IMAGE_MODELS[0].id;
                            const keepCurrent = draft.model_id.startsWith("@cf/");
                            updateDraft(agent.id, {
                              provider: "cloudflare",
                              model_id: keepCurrent ? draft.model_id : nextDefault,
                              useCustomModel: false,
                            });
                          }}
                          className={`py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                            draft.provider === "cloudflare"
                              ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          Cloudflare AI
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const nextDefault = DEEPSEEK_DIRECT_MODELS[0].id;
                            const keepCurrent =
                              draft.model_id.startsWith("deepseek-") &&
                              !draft.model_id.includes("/");
                            updateDraft(agent.id, {
                              provider: "deepseek",
                              model_id: keepCurrent ? draft.model_id : nextDefault,
                              useCustomModel: false,
                            });
                          }}
                          className={`py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                            draft.provider === "deepseek"
                              ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          DeepSeek Direct
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          const nextDefault = isImageAgent
                            ? OPENROUTER_IMAGE_MODELS[0].id
                            : OPENROUTER_POPULAR_MODELS[0].id;
                          const keepCurrent =
                            draft.model_id.includes("/") &&
                            !draft.model_id.startsWith("@cf/") &&
                            (!isImageAgent ||
                              OPENROUTER_IMAGE_MODELS.some((m) => m.id === draft.model_id));
                          updateDraft(agent.id, {
                            provider: "openrouter",
                            model_id: keepCurrent ? draft.model_id : nextDefault,
                            useCustomModel: false,
                          });
                        }}
                        className={`py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                          draft.provider === "openrouter"
                            ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        OpenRouter
                      </button>
                    </div>
                  </div>

                  {/* Ana Model + Yedek Model */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                        <Cpu className="h-3 w-3 text-[var(--accent)]" />
                        <span>Birincil Model</span>
                      </label>
                      <select
                        value={
                          draft.useCustomModel
                            ? CUSTOM_SENTINEL
                            : modelOptions.some((o) => o.id === draft.model_id)
                              ? draft.model_id
                              : CUSTOM_SENTINEL
                        }
                        onChange={(e) => {
                          if (e.target.value === CUSTOM_SENTINEL) {
                            updateDraft(agent.id, { useCustomModel: true });
                          } else {
                            updateDraft(agent.id, {
                              model_id: e.target.value,
                              useCustomModel: false,
                            });
                          }
                        }}
                        className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                      >
                        {modelOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                        <option value={CUSTOM_SENTINEL}>Özel model ID gir...</option>
                      </select>

                      {(draft.useCustomModel ||
                        !modelOptions.some((o) => o.id === draft.model_id)) && (
                        <input
                          type="text"
                          value={draft.model_id}
                          onChange={(e) =>
                            updateDraft(agent.id, {
                              model_id: e.target.value,
                              useCustomModel: true,
                            })
                          }
                          placeholder={
                            isImageAgent
                              ? draft.provider === "cloudflare"
                                ? "örn: @cf/black-forest-labs/flux-1-schnell"
                                : "örn: google/gemini-2.5-flash-image"
                              : draft.provider === "openrouter"
                                ? "örn: anthropic/claude-sonnet-5"
                                : "örn: gemini-2.5-flash"
                          }
                          className="mt-1.5 w-full rounded-[2px] border border-[var(--accent)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs focus:outline-none"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                        Yedek Model (Fallback)
                      </label>
                      <input
                        type="text"
                        value={draft.fallback_model_id}
                        onChange={(e) =>
                          updateDraft(agent.id, { fallback_model_id: e.target.value })
                        }
                        placeholder={
                          isImageAgent
                            ? "Örn: black-forest-labs/flux.2-pro"
                            : "Örn: gemini-2.5-flash"
                        }
                        className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2">
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        <span>Sıcaklık (Temperature)</span>
                        <span className="rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-semibold text-[var(--text-primary)]">
                          {draft.temperature.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 flex-1 min-w-[160px] max-w-[260px]">
                        <span className="font-mono text-[9.5px] text-[var(--text-muted)]">0.0</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={draft.temperature}
                          onChange={(e) =>
                            updateDraft(agent.id, {
                              temperature: Math.min(1, Math.max(0, Number(e.target.value))),
                            })
                          }
                          aria-label={`${agent.name} temperature`}
                          className="w-full accent-[var(--accent)] cursor-pointer"
                        />
                        <span className="font-mono text-[9.5px] text-[var(--text-muted)]">1.0</span>
                      </div>
                    </div>
                  </div>

                  {/* Sistem Promptu (Açılır / Kapanır Editör) */}
                  <div className="border border-[var(--grid-line)] bg-[var(--bg-surface)]">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPromptIds((prev) => ({
                          ...prev,
                          [agent.id]: !prev[agent.id],
                        }))
                      }
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <span>
                        Sistem Promptu ({draft.system_prompt.length} karakter)
                      </span>
                      {promptExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5 text-[var(--accent)]" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      )}
                    </button>

                    {promptExpanded && (
                      <div className="border-t border-[var(--grid-line)] p-3">
                        <textarea
                          rows={6}
                          value={draft.system_prompt}
                          onChange={(e) =>
                            updateDraft(agent.id, { system_prompt: e.target.value })
                          }
                          placeholder="Ajanın rolünü, tonunu ve görev sınırlarını tanımlayın..."
                          className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] p-2.5 font-mono text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* GERİ BİLDİRİM DEFTERİ (KURALLAR) */}
                  <div className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] p-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>Geri Bildirim Defteri (Kurallar)</span>
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {agent.active_rules_count}/{agent.rules.length} aktif
                      </span>
                    </div>

                    {/* Tek Satırda Yeni Kural Ekle */}
                    <div className="mt-3 flex gap-1.5">
                      <input
                        type="text"
                        value={newRuleInputs[agent.id] ?? ""}
                        onChange={(e) =>
                          setNewRuleInputs((prev) => ({
                            ...prev,
                            [agent.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleAddRule(agent);
                          }
                        }}
                        placeholder="Yeni editoryal kural ekle (Enter)..."
                        className="flex-1 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={busyRuleKey === `add-${agent.id}`}
                        onClick={() => void handleAddRule(agent)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-[2px] bg-[var(--text-primary)] px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {busyRuleKey === `add-${agent.id}` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Plus className="h-3 w-3" />
                        )}
                        <span>Ekle</span>
                      </button>
                    </div>

                    {/* Mevcut Kurallar */}
                    {agent.rules.length === 0 ? (
                      <p className="mt-3 font-mono text-[10.5px] text-[var(--text-muted)]">
                        Henüz kural eklenmedi. Eklenen aktif kurallar otomatik olarak sistem
                        promptuna dahil edilir.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-[var(--grid-line)] border-t border-[var(--grid-line)]">
                        {agent.rules.map((rule) => (
                          <li
                            key={rule.id}
                            className="flex items-start justify-between gap-2.5 py-2.5"
                          >
                            <p
                              className={`text-xs leading-relaxed ${
                                rule.is_active
                                  ? "text-[var(--text-primary)]"
                                  : "text-[var(--text-muted)] line-through"
                              }`}
                            >
                              {rule.rule_text}
                            </p>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                disabled={busyRuleKey === `toggle-${rule.id}`}
                                onClick={() => void handleToggleRule(agent, rule)}
                                className={`border px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase cursor-pointer ${
                                  rule.is_active
                                    ? "border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                    : "border-[var(--grid-line)] text-[var(--text-muted)]"
                                }`}
                              >
                                {rule.is_active ? "Açık" : "Kapalı"}
                              </button>
                              <button
                                type="button"
                                disabled={busyRuleKey === `del-${rule.id}`}
                                onClick={() => void handleDeleteRule(agent, rule)}
                                className="border border-[var(--grid-line)] p-1 text-[var(--text-muted)] hover:border-red-500 hover:text-red-600 cursor-pointer"
                                aria-label="Kuralı sil"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
