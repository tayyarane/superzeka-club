"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Bot,
  CheckCircle2,
  Compass,
  Cpu,
  Edit3,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  RefreshCw,
  Save,
  Send,
  Sparkles,
} from "lucide-react";
import { slugifyTr } from "@/lib/slugify";
import { AdminPipelinePanel } from "@/components/AdminPipelinePanel";
import type { WorkshopTrack } from "@/types/content";

interface AdminAgentDeskProps {
  geminiConfigured: boolean;
  onSaved: () => Promise<void>;
  onToast: (kind: "ok" | "err", text: string) => void;
  onEditArticleById?: (articleId: string) => void;
}

type AgentMode = "article" | "tool" | "workshop";
type SectionOption = "auto" | "nabiz" | "atolye";
type AudienceOption = "auto" | "herkes" | "genc" | "teknik";

interface LiveModelOption {
  id: string;
  displayName: string;
}

interface GeneratedArticle {
  title: string;
  slug: string;
  section: "nabiz" | "atolye";
  audience: "herkes" | "genc" | "teknik";
  summary: string;
  one_liner: string;
  daily_impact: string;
  content: string;
  technical_summary: string;
  technical_content: string;
  technical_bullets: string[];
  code_snippet: string | null;
  verdict: string;
  x_summary: string;
  discussion_prompt: string;
  tags: string[];
  source_name: string;
  source_url: string;
  cover_image: string;
  usedModel: string;
}

interface GeneratedTool {
  name: string;
  slug: string;
  description: string;
  category: string;
  pricing: string;
  turkish_score: string;
  url: string;
  usedModel: string;
}

interface GeneratedWorkshopCard {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  track: WorkshopTrack;
  status: "draft" | "published";
  difficulty: string;
  duration: string;
  toolsNeeded: string[];
  coverImage: string;
  writerModel: string;
  coverModel: string;
  refUrl?: string;
  topicRationale?: string;
  previewUrl: string;
}

const CUSTOM_MODEL_SENTINEL = "__custom__";
const DEFAULT_MANUAL_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MANUAL_MODELS: LiveModelOption[] = [
  { id: "gemini-3.5-flash-lite", displayName: "Gemini 3.5 Flash-Lite" },
  { id: "gemini-3.5-flash", displayName: "Gemini 3.5 Flash" },
];

function isBlockedManualModel(id: string): boolean {
  const lower = id.trim().toLowerCase();
  if (lower === "gemini-3.5-flash-lite" || lower === "gemini-3.5-flash") {
    return false;
  }
  return lower.includes("3.8") || /-(preview|exp)\b/.test(lower);
}

const TOOL_CATEGORIES = ["Sohbet", "Kod", "Görsel", "Ses & Video", "Üretkenlik"];
const PRICING_OPTIONS = ["Ücretsiz", "Freemium", "Ücretli"];
const COVER_PRESETS = [
  { label: "Edge AI", path: "/images/editorial-edge.jpg" },
  { label: "Ajanlar", path: "/images/editorial-agents.jpg" },
  { label: "Editorial", path: "/images/editorial-hero.jpg" },
  { label: "Donanım", path: "/images/editorial-hardware.jpg" },
];

export function AdminAgentDesk({
  geminiConfigured,
  onSaved,
  onToast,
  onEditArticleById,
}: AdminAgentDeskProps) {
  const [mode, setMode] = useState<AgentMode>("article");

  // Canlı Gemini model listesi (varsayılan: gemini-2.5-flash)
  const [liveModels, setLiveModels] = useState<LiveModelOption[]>(FALLBACK_MANUAL_MODELS);
  const [loadingModels, setLoadingModels] = useState<boolean>(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [modelSelection, setModelSelection] = useState<string>(DEFAULT_MANUAL_MODEL);
  const [customModelName, setCustomModelName] = useState<string>("");

  // Yazı üretimi girdileri — varsayılan: Otomatik (Ajan Seçsin)
  const [topicOrSource, setTopicOrSource] = useState("");
  const [section, setSection] = useState<SectionOption>("auto");
  const [audience, setAudience] = useState<AudienceOption>("auto");
  const [sourceUrl, setSourceUrl] = useState("");

  // Araç üretimi girdisi
  const [toolNameOrUrl, setToolNameOrUrl] = useState("");

  // Atölye üretimi girdileri (Hikaye Promptu + İlham Linki + Kulvar + Yayın Durumu)
  const [workshopTopic, setWorkshopTopic] = useState("");
  const [workshopRefUrl, setWorkshopRefUrl] = useState("");
  const [workshopTrack, setWorkshopTrack] = useState<WorkshopTrack>("Günlük Hayat");
  const [workshopPublishMode, setWorkshopPublishMode] = useState<"draft" | "published">("draft");

  // Üretim & Kayıt durumları
  const [generating, setGenerating] = useState(false);
  const [savingStatus, setSavingStatus] = useState<"draft" | "published" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSavedNote, setLastSavedNote] = useState<string | null>(null);

  // Düzenlenebilir önizleme state'leri
  const [articleDraft, setArticleDraft] = useState<GeneratedArticle | null>(null);
  const [toolDraft, setToolDraft] = useState<GeneratedTool | null>(null);
  const [workshopResult, setWorkshopResult] = useState<GeneratedWorkshopCard | null>(null);

  const loadLiveModels = useCallback(
    async (forceRefresh = false) => {
      if (!geminiConfigured) return;
      setLoadingModels(true);
      setModelsError(null);

      try {
        const res = await fetch(
          `/api/admin/agent/models${forceRefresh ? "?refresh=1" : ""}`,
          { cache: "no-store" }
        );
        const json = (await res.json()) as {
          models?: LiveModelOption[];
          defaultModel?: string | null;
          error?: string;
        };

        if (!res.ok) {
          setModelsError(json.error ?? "Canlı model listesi alınamadı.");
          return;
        }

        const filtered = (json.models ?? []).filter(
          (m) => m.id && !isBlockedManualModel(m.id)
        );
        const merged = [...FALLBACK_MANUAL_MODELS];
        for (const item of filtered) {
          if (!merged.some((m) => m.id === item.id)) {
            merged.push(item);
          }
        }
        const list = merged;
        setLiveModels(list);

        // Varsayılan olarak her zaman gemini-3.5-flash-lite seç (kullanıcı özel model girmediyse)
        setModelSelection((prev) => {
          if (prev === CUSTOM_MODEL_SENTINEL) return prev;
          if (prev && !isBlockedManualModel(prev) && list.some((m) => m.id === prev)) {
            return prev;
          }
          return DEFAULT_MANUAL_MODEL;
        });

        if (forceRefresh) {
          onToast("ok", `${list.length} aktif Gemini modeli güncellendi.`);
        }
      } catch {
        setModelsError("Model listesi alınırken bağlantı hatası oluştu.");
      } finally {
        setLoadingModels(false);
      }
    },
    [geminiConfigured, onToast]
  );

  useEffect(() => {
    void loadLiveModels(false);
  }, [loadLiveModels]);

  const activeModel =
    modelSelection === CUSTOM_MODEL_SENTINEL
      ? customModelName.trim()
      : modelSelection;

  const activeUsedModel =
    mode === "article"
      ? articleDraft?.usedModel
      : mode === "tool"
        ? toolDraft?.usedModel
        : workshopResult?.writerModel;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (generating) return;

    if (mode === "article" && !topicOrSource.trim()) {
      setError("Lütfen bir konu, not veya ham haber metni girin.");
      return;
    }
    if (mode === "tool" && !toolNameOrUrl.trim()) {
      setError("Lütfen bir araç adı veya URL girin.");
      return;
    }
    if (
      mode === "workshop" &&
      workshopRefUrl.trim() &&
      !/^https?:\/\/[^\s]+$/i.test(workshopRefUrl.trim())
    ) {
      setError("Örnek / İlham Linki geçerli bir http:// veya https:// URL'si olmalıdır.");
      return;
    }

    setGenerating(true);
    setError(null);
    setLastSavedNote(null);

    if (mode === "workshop") {
      try {
        const res = await fetch("/api/admin/workshop/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: workshopTopic.trim() || "auto",
            refUrl: workshopRefUrl.trim(),
            track: workshopTrack,
            publishMode: workshopPublishMode,
          }),
        });

        const json = (await res.json()) as {
          ok?: boolean;
          workshop?: GeneratedWorkshopCard;
          error?: string;
        };

        if (!res.ok || !json.ok || !json.workshop) {
          const msg = json.error ?? "Atölye rehberi üretilemedi. Lütfen tekrar deneyin.";
          setError(msg);
          onToast("err", msg);
          return;
        }

        setWorkshopResult(json.workshop);
        const statusMsg =
          json.workshop.status === "published"
            ? `"${json.workshop.title}" doğrudan Atölye'de yayınlandı!`
            : `"${json.workshop.title}" İpek kapağıyla taslak olarak kaydedildi.`;
        setLastSavedNote(statusMsg);
        onToast("ok", statusMsg);
        await onSaved();
      } catch {
        const msg = "Atölye üretilirken ağ hatası oluştu.";
        setError(msg);
        onToast("err", msg);
      } finally {
        setGenerating(false);
      }
      return;
    }

    try {
      const res = await fetch("/api/admin/agent/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "article"
            ? {
                mode: "article",
                ...(activeModel ? { model: activeModel } : {}),
                topicOrSource: topicOrSource.trim(),
                section,
                audience,
                sourceUrl: sourceUrl.trim(),
              }
            : {
                mode: "tool",
                ...(activeModel ? { model: activeModel } : {}),
                toolNameOrUrl: toolNameOrUrl.trim(),
              }
        ),
      });

      const json = (await res.json()) as {
        mode?: AgentMode;
        usedModel?: string;
        result?: Record<string, unknown>;
        error?: string;
      };

      if (!res.ok || !json.result) {
        setError(json.error ?? "Ajan içerik üretemedi. Lütfen tekrar deneyin.");
        return;
      }

      const usedModel = json.usedModel ?? activeModel ?? "gemini";

      if (mode === "article") {
        const r = json.result;
        const resolvedSection: "nabiz" | "atolye" =
          r.section === "atolye" ? "atolye" : "nabiz";
        const resolvedAudience: "herkes" | "genc" | "teknik" =
          r.audience === "genc" || r.audience === "teknik" ? r.audience : "herkes";

        setArticleDraft({
          title: String(r.title ?? ""),
          slug: String(r.slug ?? ""),
          section: resolvedSection,
          audience: resolvedAudience,
          summary: String(r.summary_simple ?? r.summary ?? ""),
          one_liner: String(r.one_liner ?? ""),
          daily_impact: String(r.daily_impact ?? ""),
          content: String(r.content ?? ""),
          technical_summary: String(r.technical_summary ?? ""),
          technical_content: String(r.technical_content ?? ""),
          technical_bullets: Array.isArray(r.technical_bullets)
            ? r.technical_bullets.filter((b): b is string => typeof b === "string")
            : [],
          code_snippet: typeof r.code_snippet === "string" ? r.code_snippet : null,
          verdict: String(r.verdict ?? ""),
          x_summary: String(r.x_summary ?? ""),
          discussion_prompt: String(r.discussion_prompt ?? ""),
          tags: Array.isArray(r.tags)
            ? r.tags.filter((t): t is string => typeof t === "string")
            : [],
          source_name: String(r.source_name ?? "SüperZeka Ajanı"),
          source_url: String(r.source_url ?? sourceUrl.trim()),
          cover_image:
            resolvedSection === "atolye"
              ? "/images/editorial-agents.jpg"
              : "/images/editorial-edge.jpg",
          usedModel,
        });
      } else {
        const r = json.result;
        setToolDraft({
          name: String(r.name ?? ""),
          slug: String(r.slug ?? ""),
          description: String(r.description ?? ""),
          category: String(r.category ?? "Sohbet"),
          pricing: String(r.pricing ?? "Freemium"),
          turkish_score: String(r.turkish_score ?? "8.5"),
          url: String(r.url ?? "https://"),
          usedModel,
        });
      }
    } catch {
      setError("Ajan servisine bağlanırken ağ hatası oluştu.");
    } finally {
      setGenerating(false);
    }
  };

  const handlePersistArticle = async (status: "draft" | "published") => {
    if (!articleDraft || !articleDraft.title.trim() || savingStatus) return;
    setSavingStatus(status);
    setError(null);

    try {
      const res = await fetch("/api/admin/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: articleDraft.title.trim(),
          slug: articleDraft.slug.trim() || slugifyTr(articleDraft.title),
          section: articleDraft.section,
          audience: articleDraft.audience,
          summary: articleDraft.summary.trim(),
          summary_simple: articleDraft.summary.trim(),
          one_liner: articleDraft.one_liner.trim(),
          daily_impact: articleDraft.daily_impact.trim(),
          content: articleDraft.content.trim(),
          technical_summary: articleDraft.technical_summary.trim(),
          technical_content: articleDraft.technical_content.trim(),
          technical_bullets: articleDraft.technical_bullets,
          code_snippet: articleDraft.code_snippet,
          verdict: articleDraft.verdict.trim(),
          x_summary: articleDraft.x_summary.trim(),
          discussion_prompt: articleDraft.discussion_prompt.trim(),
          tags: articleDraft.tags,
          source_name: articleDraft.source_name.trim(),
          source_url: articleDraft.source_url.trim(),
          cover_image: articleDraft.cover_image.trim() || "/images/editorial-edge.jpg",
          status,
        }),
      });

      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        const msg = json.error ?? "Yazı Supabase'e kaydedilemedi.";
        setError(msg);
        onToast("err", msg);
        return;
      }

      const successText =
        status === "published"
          ? `"${articleDraft.title}" doğrudan yayınlandı.`
          : `"${articleDraft.title}" taslak olarak kaydedildi.`;
      setLastSavedNote(successText);
      onToast("ok", successText);
      await onSaved();
    } catch {
      onToast("err", "Kaydetme sırasında ağ hatası oluştu.");
    } finally {
      setSavingStatus(null);
    }
  };

  const handlePersistTool = async (status: "draft" | "published") => {
    if (!toolDraft || !toolDraft.name.trim() || savingStatus) return;
    setSavingStatus(status);
    setError(null);

    try {
      const res = await fetch("/api/admin/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: toolDraft.name.trim(),
          slug: toolDraft.slug.trim() || slugifyTr(toolDraft.name),
          tagline: toolDraft.description.trim(),
          description: toolDraft.description.trim(),
          category: toolDraft.category,
          categories: [toolDraft.category],
          pricing: toolDraft.pricing,
          turkish_score: Number(toolDraft.turkish_score),
          url: toolDraft.url.trim(),
          status,
        }),
      });

      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        const msg = json.error ?? "Araç kartı Supabase'e kaydedilemedi.";
        setError(msg);
        onToast("err", msg);
        return;
      }

      const successText =
        status === "published"
          ? `"${toolDraft.name}" Dizin'de doğrudan yayınlandı.`
          : `"${toolDraft.name}" taslak araç olarak kaydedildi.`;
      setLastSavedNote(successText);
      onToast("ok", successText);
      await onSaved();
    } catch {
      onToast("err", "Araç kaydedilirken ağ hatası oluştu.");
    } finally {
      setSavingStatus(null);
    }
  };

  return (
    <section>
      {/* FAZ 2: Otonom Haber Merkezi Kuyruk & pgvector Hafıza Paneli */}
      <AdminPipelinePanel onArticleCreated={onSaved} onToast={onToast} />

      {/* Üst Alt-Mod Seçici + Canlı Model Seçici Şeridi */}
      <div className="flex flex-col gap-3 border-b border-[var(--grid-line)] px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="inline-grid grid-cols-1 sm:grid-cols-3 border border-[var(--grid-line)] bg-[var(--bg-surface)] p-1 self-start"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "article"}
            onClick={() => {
              setMode("article");
              setError(null);
              setLastSavedNote(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
              mode === "article"
                ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Yazı Üret</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === "tool"}
            onClick={() => {
              setMode("tool");
              setError(null);
              setLastSavedNote(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
              mode === "tool"
                ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Araç Kartı Üret</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === "workshop"}
            onClick={() => {
              setMode("workshop");
              setError(null);
              setLastSavedNote(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
              mode === "workshop"
                ? "bg-[var(--accent)] text-white"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Atölye Üret</span>
          </button>
        </div>

        {/* Sağ Üst: Canlı Gemini API Model Seçici + Yenileme Butonu */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2.5 py-1.5">
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${
                geminiConfigured ? "bg-emerald-500" : "bg-amber-500"
              }`}
              title={geminiConfigured ? "GEMINI_API_KEY aktif" : "GEMINI_API_KEY eksik"}
            />
            <Cpu className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
            <label
              htmlFor="agent-model-select"
              className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]"
            >
              Model:
            </label>
            <select
              id="agent-model-select"
              value={modelSelection}
              disabled={generating || loadingModels}
              onChange={(e) => setModelSelection(e.target.value)}
              className="max-w-[240px] bg-transparent font-mono text-[11px] font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer disabled:opacity-60"
            >
              {loadingModels && liveModels.length === 0 ? (
                <option value="">Modeller yükleniyor...</option>
              ) : liveModels.length > 0 ? (
                liveModels.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    className="bg-[var(--bg-surface)] text-[var(--text-primary)]"
                  >
                    {m.id}
                  </option>
                ))
              ) : (
                <option value="">Canlı liste yok (Otomatik)</option>
              )}
              <option
                value={CUSTOM_MODEL_SENTINEL}
                className="bg-[var(--bg-surface)] text-[var(--text-primary)]"
              >
                Özel model adı gir...
              </option>
            </select>
          </div>

          <button
            type="button"
            disabled={loadingModels || !geminiConfigured}
            onClick={() => void loadLiveModels(true)}
            title="Canlı Gemini model listesini yenile"
            aria-label="Model listesini yenile"
            className="inline-flex h-[32px] w-[32px] items-center justify-center border border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingModels ? "animate-spin" : ""}`} />
          </button>

          {modelSelection === CUSTOM_MODEL_SENTINEL && (
            <input
              type="text"
              disabled={generating}
              value={customModelName}
              onChange={(e) => setCustomModelName(e.target.value)}
              placeholder="Örn: gemini-3.5-flash-lite"
              className="w-48 rounded-[2px] border border-[var(--accent)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          )}
        </div>
      </div>

      {!geminiConfigured && (
        <div className="flex items-start gap-2.5 border-b border-[var(--grid-line)] bg-amber-500/10 px-6 py-3 text-xs text-amber-800 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Sunucuda <code className="font-mono">GEMINI_API_KEY</code> tanımlı görünmüyor.
            Cloudflare Workers ortam değişkenlerine eklediğinizde canlı model listesi ve ajan
            anında aktif olur.
          </span>
        </div>
      )}

      {modelsError && (
        <div className="flex items-start gap-2.5 border-b border-[var(--grid-line)] bg-amber-500/10 px-6 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Canlı model listesi uyarısı: {modelsError}</span>
        </div>
      )}

      {/* 12 Sütunlu Ajan Çalışma Masası */}
      <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* SOL 5 SÜTUN: Ajan Brifing Formu */}
        <form
          onSubmit={handleGenerate}
          className="p-6 sm:p-8 space-y-5 lg:col-span-5 bg-[var(--bg-canvas)]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              <Bot className="h-4 w-4" />
              <span>
                {mode === "article"
                  ? "01 / Editoryal Yazı Brifingi"
                  : mode === "tool"
                    ? "01 / Dizin Araç Brifingi"
                    : "01 / Hikayeli Atölye Stüdyosu"}
              </span>
            </div>
            <span className="font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
              CANLI YEDEKLEME ({liveModels.length || "OTO"})
            </span>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === "article" ? (
            <>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Konu, Not veya Ham Haber Metni *
                </label>
                <textarea
                  rows={7}
                  required
                  disabled={generating}
                  value={topicOrSource}
                  onChange={(e) => setTopicOrSource(e.target.value)}
                  placeholder="İngilizce bir haber özeti, kendi ham notların veya işlemek istediğin konu başlığını yapıştır..."
                  className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm leading-relaxed focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    Bölüm
                  </label>
                  <select
                    value={section}
                    disabled={generating}
                    onChange={(e) => setSection(e.target.value as SectionOption)}
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="auto">Otomatik (Ajan Seçsin)</option>
                    <option value="nabiz">Nabız (Haber)</option>
                    <option value="atolye">Atölye (Rehber)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    Hedef Kitle
                  </label>
                  <select
                    value={audience}
                    disabled={generating}
                    onChange={(e) => setAudience(e.target.value as AudienceOption)}
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="auto">Otomatik (Ajan Seçsin)</option>
                    <option value="herkes">Herkes İçin</option>
                    <option value="genc">Genç Üretici</option>
                    <option value="teknik">Derin Teknik</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Kaynak URL (Opsiyonel)
                </label>
                <input
                  type="url"
                  disabled={generating}
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </>
          ) : mode === "tool" ? (
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                Araç Adı veya Resmi URL *
              </label>
              <input
                type="text"
                required
                disabled={generating}
                value={toolNameOrUrl}
                onChange={(e) => setToolNameOrUrl(e.target.value)}
                placeholder="Örn: Windsurf, NotebookLM veya https://perplexity.ai"
                className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
              />
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                Ajan araç için abartısız Türkçe açıklama, kategori, fiyatlandırma, tahmini
                Türkçe puanı (1–10) ve slug üretir.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Konu / Hikaye Promptu (Boş bırakılırsa otomatik seçilir)
                </label>
                <textarea
                  rows={5}
                  disabled={generating}
                  value={workshopTopic}
                  onChange={(e) => setWorkshopTopic(e.target.value)}
                  placeholder="Örn: Eski aile fotoğrafları ve ses kayıtlarından yerel AI modelleriyle interaktif aile arşivi kurmak..."
                  className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm leading-relaxed focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  <Link2 className="h-3 w-3 text-[var(--accent)]" />
                  <span>Örnek / İlham Linki (Opsiyonel URL)</span>
                </label>
                <input
                  type="url"
                  disabled={generating}
                  value={workshopRefUrl}
                  onChange={(e) => setWorkshopRefUrl(e.target.value)}
                  placeholder="https://github.com/... veya ilham alınan proje/yazı linki"
                  className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  Link verildiğinde Kerem sayfayı tarar ve Atölye Hafızası ile birleştirerek özgün
                  5 aşamalı Türkçe rehbere dönüştürür.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    Atölye Kulvarı
                  </label>
                  <div className="grid grid-cols-2 border border-[var(--grid-line)] bg-[var(--bg-surface)] p-1">
                    {(["Günlük Hayat", "Üretim Masası"] as WorkshopTrack[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        disabled={generating}
                        onClick={() => setWorkshopTrack(opt)}
                        className={`py-1.5 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer ${
                          workshopTrack === opt
                            ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    Kayıt Modu
                  </label>
                  <div className="grid grid-cols-2 border border-[var(--grid-line)] bg-[var(--bg-surface)] p-1">
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => setWorkshopPublishMode("draft")}
                      className={`py-1.5 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer ${
                        workshopPublishMode === "draft"
                          ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Taslak
                    </button>
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => setWorkshopPublishMode("published")}
                      className={`py-1.5 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer ${
                        workshopPublishMode === "published"
                          ? "bg-emerald-600 text-white"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Direkt Yayın
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={generating}
            className="flex w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-70"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {mode === "workshop"
                    ? "Atölye + İpek Kapağı Üretiliyor..."
                    : "Ajan Üretiyor..."}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>
                  {mode === "workshop"
                    ? "Hikayeli Atölye + Kapak Üret"
                    : "Ajanı Çalıştır"}
                </span>
              </>
            )}
          </button>
        </form>

        {/* SAĞ 7 SÜTUN: Düzenlenebilir Önizleme & Kaydet/Yayınla */}
        <div className="p-6 sm:p-8 lg:col-span-7 bg-[var(--bg-surface)]/65">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--grid-line)] pb-3.5">
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--text-primary)]">
              02 / Düzenlenebilir Ajan Çıktısı
            </span>

            {activeUsedModel ? (
              <span className="inline-flex items-center gap-1.5 border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)]">
                <Cpu className="h-3 w-3" />
                <span>Model: {activeUsedModel}</span>
              </span>
            ) : (
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                JSON → EDİTÖR ÖNİZLEME
              </span>
            )}
          </div>

          {lastSavedNote && (
            <div className="mt-4 flex items-center gap-2 border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300 animate-content-fade">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{lastSavedNote}</span>
            </div>
          )}

          {generating ? (
            <div className="flex flex-col items-center justify-center py-20 text-center animate-content-fade">
              <div className="flex h-12 w-12 items-center justify-center border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
              <p className="mt-4 font-display text-lg font-bold">
                SüperZeka Ajanı çalışıyor...
              </p>
              <p className="mt-1 max-w-sm font-mono text-[11px] text-[var(--text-muted)]">
                <strong className="text-[var(--text-primary)]">
                  {activeModel || "Canlı en güncel Flash"}
                </strong>{" "}
                ile üretim yapılıyor (yoğunlukta canlı yedek zinciri devreye girer).
              </p>
            </div>
          ) : mode === "article" ? (
            articleDraft ? (
              <div className="mt-5 space-y-4 animate-content-fade">
                <div className="grid grid-cols-1 gap-3 border border-[var(--grid-line)] bg-[var(--bg-canvas)] p-3.5 sm:grid-cols-2">
                  <div>
                    <label className="block font-mono text-[9.5px] uppercase tracking-wider text-[var(--accent)] mb-1">
                      Belirlenen Bölüm
                    </label>
                    <select
                      value={articleDraft.section}
                      onChange={(e) =>
                        setArticleDraft({
                          ...articleDraft,
                          section: e.target.value as "nabiz" | "atolye",
                        })
                      }
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold focus:border-[var(--accent)] focus:outline-none"
                    >
                      <option value="nabiz">Nabız (Haber)</option>
                      <option value="atolye">Atölye (Rehber)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-mono text-[9.5px] uppercase tracking-wider text-[var(--accent)] mb-1">
                      Belirlenen Hedef Kitle
                    </label>
                    <select
                      value={articleDraft.audience}
                      onChange={(e) =>
                        setArticleDraft({
                          ...articleDraft,
                          audience: e.target.value as "herkes" | "genc" | "teknik",
                        })
                      }
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold focus:border-[var(--accent)] focus:outline-none"
                    >
                      <option value="herkes">Herkes İçin (herkes)</option>
                      <option value="genc">Genç Üretici (genc)</option>
                      <option value="teknik">Derin Teknik (teknik)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Başlık
                    </label>
                    <input
                      type="text"
                      value={articleDraft.title}
                      onChange={(e) =>
                        setArticleDraft({ ...articleDraft, title: e.target.value })
                      }
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-semibold focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Slug
                    </label>
                    <input
                      type="text"
                      value={articleDraft.slug}
                      onChange={(e) =>
                        setArticleDraft({ ...articleDraft, slug: e.target.value })
                      }
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Özet
                  </label>
                  <textarea
                    rows={2}
                    value={articleDraft.summary}
                    onChange={(e) =>
                      setArticleDraft({ ...articleDraft, summary: e.target.value })
                    }
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Sade Anlatım İçeriği (Markdown)
                  </label>
                  <textarea
                    rows={8}
                    value={articleDraft.content}
                    onChange={(e) =>
                      setArticleDraft({ ...articleDraft, content: e.target.value })
                    }
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-mono text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div className="space-y-3 border border-[var(--grid-line)] bg-[var(--bg-subtle)]/50 p-4">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                    Derin Analiz Katmanı
                  </p>
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Derin Analiz Özeti
                    </label>
                    <textarea
                      rows={2}
                      value={articleDraft.technical_summary}
                      onChange={(e) =>
                        setArticleDraft({
                          ...articleDraft,
                          technical_summary: e.target.value,
                        })
                      }
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Derin Analiz Gövdesi (Markdown)
                    </label>
                    <textarea
                      rows={6}
                      value={articleDraft.technical_content}
                      onChange={(e) =>
                        setArticleDraft({
                          ...articleDraft,
                          technical_content: e.target.value,
                        })
                      }
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Kaynak Adı
                    </label>
                    <input
                      type="text"
                      value={articleDraft.source_name}
                      onChange={(e) =>
                        setArticleDraft({ ...articleDraft, source_name: e.target.value })
                      }
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Kaynak URL
                    </label>
                    <input
                      type="text"
                      value={articleDraft.source_url}
                      onChange={(e) =>
                        setArticleDraft({ ...articleDraft, source_url: e.target.value })
                      }
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Kapak Görseli
                    </label>
                    <input
                      type="text"
                      value={articleDraft.cover_image}
                      onChange={(e) =>
                        setArticleDraft({ ...articleDraft, cover_image: e.target.value })
                      }
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                    />
                    <div className="mt-1 flex flex-wrap gap-1">
                      {COVER_PRESETS.map((p) => (
                        <button
                          key={p.path}
                          type="button"
                          onClick={() =>
                            setArticleDraft({ ...articleDraft, cover_image: p.path })
                          }
                          className="border border-[var(--grid-line)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--grid-line)] pt-5">
                  <button
                    type="button"
                    disabled={savingStatus !== null}
                    onClick={() => void handlePersistArticle("draft")}
                    className="inline-flex items-center gap-2 rounded-[2px] border border-[var(--text-primary)] bg-[var(--bg-canvas)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {savingStatus === "draft" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>Taslak Olarak Kaydet</span>
                  </button>

                  <button
                    type="button"
                    disabled={savingStatus !== null}
                    onClick={() => void handlePersistArticle("published")}
                    className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--accent)] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {savingStatus === "published" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>Doğrudan Yayınla</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-20 text-center">
                <Sparkles className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
                <p className="mt-3 font-display text-base font-bold">
                  Yazı Önizlemesi Hazır Bekliyor
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Soldan bir konu veya ham haber yapıştırıp{" "}
                  <strong>Ajanı Çalıştır</strong> butonuna basın.
                </p>
              </div>
            )
          ) : mode === "tool" ? (
            toolDraft ? (
            <div className="mt-5 space-y-4 animate-content-fade">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Araç Adı
                  </label>
                  <input
                    type="text"
                    value={toolDraft.name}
                    onChange={(e) => setToolDraft({ ...toolDraft, name: e.target.value })}
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-semibold focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Slug
                  </label>
                  <input
                    type="text"
                    value={toolDraft.slug}
                    onChange={(e) => setToolDraft({ ...toolDraft, slug: e.target.value })}
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                  Kısa Açıklama
                </label>
                <textarea
                  rows={3}
                  value={toolDraft.description}
                  onChange={(e) =>
                    setToolDraft({ ...toolDraft, description: e.target.value })
                  }
                  className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Kategori
                  </label>
                  <select
                    value={toolDraft.category}
                    onChange={(e) =>
                      setToolDraft({ ...toolDraft, category: e.target.value })
                    }
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  >
                    {TOOL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Fiyatlandırma
                  </label>
                  <select
                    value={toolDraft.pricing}
                    onChange={(e) =>
                      setToolDraft({ ...toolDraft, pricing: e.target.value })
                    }
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  >
                    {PRICING_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Türkçe Puanı (1-10)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    step="0.1"
                    value={toolDraft.turkish_score}
                    onChange={(e) =>
                      setToolDraft({ ...toolDraft, turkish_score: e.target.value })
                    }
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    URL
                  </label>
                  <input
                    type="url"
                    value={toolDraft.url}
                    onChange={(e) => setToolDraft({ ...toolDraft, url: e.target.value })}
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--grid-line)] pt-5">
                <button
                  type="button"
                  disabled={savingStatus !== null}
                  onClick={() => void handlePersistTool("draft")}
                  className="inline-flex items-center gap-2 rounded-[2px] border border-[var(--text-primary)] bg-[var(--bg-canvas)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingStatus === "draft" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>Taslak Olarak Kaydet</span>
                </button>

                <button
                  type="button"
                  disabled={savingStatus !== null}
                  onClick={() => void handlePersistTool("published")}
                  className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--accent)] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingStatus === "published" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>Doğrudan Yayınla</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="py-20 text-center">
              <Compass className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
              <p className="mt-3 font-display text-base font-bold">
                Araç Kartı Önizlemesi Hazır Bekliyor
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Soldan bir araç adı veya URL girip <strong>Ajanı Çalıştır</strong> butonuna
                basın.
              </p>
            </div>
          )
          ) : workshopResult ? (
            <div className="mt-5 space-y-5 animate-content-fade">
              <div className="overflow-hidden border border-[var(--grid-line)] bg-[var(--bg-canvas)]">
                <div className="relative aspect-video w-full bg-[#070709]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={workshopResult.coverImage}
                    alt={workshopResult.title}
                    className="h-full w-full object-cover"
                  />
                  <span
                    className={`absolute left-3 top-3 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider ${
                      workshopResult.status === "published"
                        ? "bg-emerald-600 text-white"
                        : "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    }`}
                  >
                    {workshopResult.status === "published" ? "YAYINDA" : "TASLAK KAYDEDİLDİ"}
                  </span>
                </div>

                <div className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    <span className="border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent)]">
                      {workshopResult.track}
                    </span>
                    <span>•</span>
                    <span>{workshopResult.difficulty}</span>
                    <span>•</span>
                    <span>{workshopResult.duration}</span>
                  </div>

                  <h3 className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
                    {workshopResult.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {workshopResult.subtitle}
                  </p>

                  {workshopResult.toolsNeeded.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {workshopResult.toolsNeeded.map((tool) => (
                        <span
                          key={tool}
                          className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="border-t border-[var(--grid-line)] pt-3 font-mono text-[10.5px] text-[var(--text-muted)] space-y-1">
                    <div>
                      Yazar Modeli: <span className="text-[var(--text-primary)]">{workshopResult.writerModel}</span> • Kapak: <span className="text-[var(--text-primary)]">{workshopResult.coverModel}</span>
                    </div>
                    <div>
                      Slug: <span className="text-[var(--text-primary)]">{workshopResult.slug}</span>
                    </div>
                    {workshopResult.refUrl && (
                      <div className="truncate">
                        İlham Linki: <span className="text-[var(--text-primary)]">{workshopResult.refUrl}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                {onEditArticleById && (
                  <button
                    type="button"
                    onClick={() => onEditArticleById(workshopResult.id)}
                    className="inline-flex items-center gap-2 rounded-[2px] border border-[var(--text-primary)] bg-[var(--bg-canvas)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Yazıyı Düzenle</span>
                  </button>
                )}

                <a
                  href={workshopResult.previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--accent)] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[var(--accent-hover)] transition-colors"
                >
                  <span>
                    {workshopResult.status === "published"
                      ? "Canlı Rehberi Aç"
                      : "Rehber Önizleme Linki"}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ) : (
            <div className="py-20 text-center">
              <BookOpen className="mx-auto h-6 w-6 text-[var(--accent)]" />
              <p className="mt-3 font-display text-base font-bold">
                Hikayeli Atölye Stüdyosu Hazır
              </p>
              <p className="mt-1.5 mx-auto max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
                Soldan bir hikaye fikri yazın, opsiyonel ilham linki ekleyin veya boş bırakıp
                otomatik seçtirerek <strong>Claude Sonnet 5.5 + İpek</strong> ile eksiksiz
                Atölye rehberi üretin.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
