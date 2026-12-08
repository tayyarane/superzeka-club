"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Compass,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  Rss,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { slugifyTr } from "@/lib/slugify";
import { CopyButton } from "@/components/CopyButton";
import { AdminAgentDesk } from "@/components/AdminAgentDesk";
import { AdminAgentsRoster } from "@/components/AdminAgentsRoster";
import { AdminCommunityTab } from "@/components/AdminCommunityTab";
import { AdminSourcesTab } from "@/components/AdminSourcesTab";

interface AdminDashboardProps {
  initialAuthenticated: boolean;
  adminConfigured: boolean;
  supabaseAdminConfigured: boolean;
  geminiConfigured: boolean;
  openrouterConfigured: boolean;
  deepseekConfigured?: boolean;
}

type AdminTab =
  | "articles"
  | "tools"
  | "subscribers"
  | "community"
  | "agent"
  | "roster"
  | "sources";

interface ArticleDistribution {
  x_thread?: string[];
  linkedin_post?: string;
  newsletter_spot?: string;
  generated_by?: string;
  generated_at?: string;
  used_model?: string;
}

interface RawArticle {
  id: string;
  title?: string;
  slug?: string;
  section?: string;
  audience?: string;
  audience_badge?: string;
  category?: string;
  track?: string | null;
  summary?: string;
  summary_simple?: string;
  subtitle?: string;
  content?: string;
  simple_content?: string;
  simple?: { tldr?: string; paragraphs?: string[] } | null;
  technical_summary?: string | null;
  technical_content?: string | null;
  technical?: { executiveSummary?: string; deepAnalysis?: string } | null;
  source_name?: string | null;
  source_url?: string | null;
  agent_meta?: {
    compiledBy?: string;
    sources?: string[];
    distribution?: ArticleDistribution | null;
  } | null;
  distribution?: ArticleDistribution | null;
  cover_image?: string | null;
  cover_image_url?: string | null;
  is_pinned?: boolean | null;
  views?: number | null;
  x_posted_at?: string | null;
  x_tweet_id?: string | null;
  status?: string;
  published_at?: string | null;
  created_at?: string | null;
}

interface XAutomationStatusState {
  configured: boolean;
  connected: boolean;
  accountHandle: string | null;
  autoPostEnabled: boolean;
  postedToday: number;
  dailyLimit: number;
  tableMissing?: boolean;
}

interface RawTool {
  id: string;
  name?: string;
  slug?: string;
  maker?: string;
  tagline?: string;
  description?: string;
  category?: string;
  categories?: string[];
  pricing?: string;
  turkish_score?: number;
  url?: string;
  status?: string;
  created_at?: string | null;
}

interface RawSubscriber {
  id: string;
  email: string;
  audience_pref?: string | null;
  preference?: string | null;
  created_at?: string | null;
}

const COVER_PRESETS = [
  { label: "Edge AI", path: "/images/editorial-edge.jpg" },
  { label: "Ajanlar", path: "/images/editorial-agents.jpg" },
  { label: "Editorial", path: "/images/editorial-hero.jpg" },
  { label: "Donanım", path: "/images/editorial-hardware.jpg" },
];

const TOOL_CATEGORIES = ["Sohbet", "Kod", "Görsel", "Ses & Video", "Üretkenlik"];
const PRICING_OPTIONS = ["Ücretsiz", "Freemium", "Ücretli"];

function formatDate(raw: string | null | undefined): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return /[",\n\r]/.test(safe) ? `"${safe}"` : safe;
}

function inferArticleSection(a: RawArticle): "nabiz" | "atolye" {
  if (a.section === "atolye" || a.track) return "atolye";
  return "nabiz";
}

function inferArticleAudience(a: RawArticle): "herkes" | "genc" | "teknik" {
  if (a.audience === "genc" || a.audience === "teknik" || a.audience === "herkes") {
    return a.audience;
  }
  const badge = (a.audience_badge ?? "").toLocaleLowerCase("tr-TR");
  if (badge.includes("genç") || badge.includes("üretici")) return "genc";
  if (badge.includes("teknik")) return "teknik";
  return "herkes";
}

function extractArticleContent(a: RawArticle): string {
  if (typeof a.content === "string" && a.content.trim()) return a.content;
  if (typeof a.simple_content === "string" && a.simple_content.trim()) return a.simple_content;
  if (Array.isArray(a.simple?.paragraphs) && a.simple.paragraphs.length > 0) {
    return a.simple.paragraphs.join("\n\n");
  }
  return "";
}

export function AdminDashboard({
  initialAuthenticated,
  adminConfigured,
  supabaseAdminConfigured,
  geminiConfigured,
  openrouterConfigured,
  deepseekConfigured = false,
}: AdminDashboardProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>("articles");
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Veriler
  const [articles, setArticles] = useState<RawArticle[]>([]);
  const [tools, setTools] = useState<RawTool[]>([]);
  const [subscribers, setSubscribers] = useState<RawSubscriber[]>([]);
  const [subscribersTotal, setSubscribersTotal] = useState(0);
  const [rosterCount, setRosterCount] = useState<number | null>(null);
  const [sourcesCount, setSourcesCount] = useState<number | null>(null);
  const [communityCounts, setCommunityCounts] = useState<{
    total: number;
    pending: number;
  } | null>(null);
  const [xStatus, setXStatus] = useState<XAutomationStatusState | null>(null);
  const [xToggling, setXToggling] = useState(false);
  const [xPostingId, setXPostingId] = useState<string | null>(null);

  // Filtreler & Silme onayı
  const [articleFilter, setArticleFilter] = useState<
    "all" | "nabiz" | "atolye" | "published" | "draft"
  >("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Yazı Formu State
  const [articleFormOpen, setArticleFormOpen] = useState(false);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [articleSlugTouched, setArticleSlugTouched] = useState(false);
  const [artTitle, setArtTitle] = useState("");
  const [artSlug, setArtSlug] = useState("");
  const [artSection, setArtSection] = useState<"nabiz" | "atolye">("nabiz");
  const [artAudience, setArtAudience] = useState<"herkes" | "genc" | "teknik">("herkes");
  const [artCategory, setArtCategory] = useState("Modeller");
  const [artSummary, setArtSummary] = useState("");
  const [artContent, setArtContent] = useState("");
  const [artTechSummary, setArtTechSummary] = useState("");
  const [artTechContent, setArtTechContent] = useState("");
  const [artEditorLayer, setArtEditorLayer] = useState<"simple" | "technical">("simple");
  const [artSourceName, setArtSourceName] = useState("");
  const [artSourceUrl, setArtSourceUrl] = useState("");
  const [artCoverImage, setArtCoverImage] = useState("/images/editorial-edge.jpg");
  const [artCoverBroken, setArtCoverBroken] = useState(false);
  const [artStatus, setArtStatus] = useState<"draft" | "published">("draft");
  const [artDistribution, setArtDistribution] = useState<ArticleDistribution | null>(null);
  const [savingArticle, setSavingArticle] = useState(false);

  // GYY Direktifli Revize Masası State
  const [reviseDirective, setReviseDirective] = useState("");
  const [reviseSaveAsRule, setReviseSaveAsRule] = useState(false);
  const [revisingArticle, setRevisingArticle] = useState(false);

  // Araç Formu State
  const [toolFormOpen, setToolFormOpen] = useState(false);
  const [editingToolId, setEditingToolId] = useState<string | null>(null);
  const [toolSlugTouched, setToolSlugTouched] = useState(false);
  const [toolName, setToolName] = useState("");
  const [toolSlug, setToolSlug] = useState("");
  const [toolMaker, setToolMaker] = useState("");
  const [toolTagline, setToolTagline] = useState("");
  const [toolCategory, setToolCategory] = useState("Sohbet");
  const [toolPricing, setToolPricing] = useState("Freemium");
  const [toolScore, setToolScore] = useState("9.0");
  const [toolUrl, setToolUrl] = useState("https://");
  const [toolStatus, setToolStatus] = useState<"draft" | "published">("published");
  const [savingTool, setSavingTool] = useState(false);

  const showToast = useCallback((kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  const loadAllData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [artRes, toolRes, subRes, xRes, agentsRes, commRes] = await Promise.all([
        fetch("/api/admin/articles", { cache: "no-store" }),
        fetch("/api/admin/tools", { cache: "no-store" }),
        fetch("/api/admin/subscribers", { cache: "no-store" }),
        fetch("/api/admin/x", { cache: "no-store" }),
        fetch("/api/admin/agents", { cache: "no-store" }),
        fetch("/api/admin/community", { cache: "no-store" }),
      ]);

      if (artRes.status === 401 || toolRes.status === 401 || subRes.status === 401) {
        setAuthenticated(false);
        return;
      }

      const [artJson, toolJson, subJson, xJson, agentsJson, commJson] = await Promise.all([
        artRes.json(),
        toolRes.json(),
        subRes.json(),
        xRes.json().catch(() => null),
        agentsRes.json().catch(() => null),
        commRes.json().catch(() => null),
      ]);

      if (artRes.ok) setArticles(artJson.articles ?? []);
      if (toolRes.ok) setTools(toolJson.tools ?? []);
      if (subRes.ok) {
        setSubscribers(subJson.subscribers ?? []);
        setSubscribersTotal(subJson.total ?? (subJson.subscribers?.length ?? 0));
      }
      if (xRes.ok && xJson) {
        setXStatus(xJson as XAutomationStatusState);
      }
      if (agentsRes.ok && Array.isArray(agentsJson?.agents)) {
        setRosterCount(agentsJson.agents.length);
      }
      if (commRes.ok && commJson) {
        setCommunityCounts({
          total: typeof commJson.total === "number" ? commJson.total : 0,
          pending: typeof commJson.pendingCount === "number" ? commJson.pendingCount : 0,
        });
      }

      if (!artRes.ok && artJson.error) showToast("err", artJson.error);
    } catch {
      showToast("err", "Veriler alınırken bağlantı hatası oluştu.");
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const xResult = params.get("x");
    if (xResult === "connected") {
      showToast("ok", "X hesabı OAuth 2.0 ile başarıyla bağlandı!");
      window.history.replaceState(null, "", "/admin");
    } else if (xResult === "error") {
      const reason = params.get("reason") || "X yetkilendirmesi tamamlanamadı.";
      showToast("err", reason);
      window.history.replaceState(null, "", "/admin");
    }
  }, [showToast]);

  const handleToggleXAutoPost = async () => {
    if (!xStatus?.connected || xToggling) return;
    setXToggling(true);
    try {
      const next = !xStatus.autoPostEnabled;
      const res = await fetch("/api/admin/x", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autoPostEnabled: next }),
      });
      const json = (await res.json()) as XAutomationStatusState & { error?: string };
      if (!res.ok) {
        showToast("err", json.error ?? "X otomatik paylaşım durumu güncellenemedi.");
        return;
      }
      setXStatus(json);
      showToast(
        "ok",
        next ? "X otomatik paylaşım AÇIK." : "X otomatik paylaşım KAPALI."
      );
    } catch {
      showToast("err", "X ayarı güncellenirken bağlantı hatası oluştu.");
    } finally {
      setXToggling(false);
    }
  };

  const handlePostArticleToX = async (article: RawArticle) => {
    if (xPostingId) return;
    setXPostingId(article.id);
    try {
      const res = await fetch("/api/admin/x/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId: article.id }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        tweetId?: string;
        mediaUploaded?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        showToast("err", json.error ?? "X paylaşımı başarısız oldu.");
        return;
      }
      setArticles((prev) =>
        prev.map((item) =>
          item.id === article.id
            ? {
                ...item,
                x_posted_at: new Date().toISOString(),
                x_tweet_id: json.tweetId ?? item.x_tweet_id,
              }
            : item
        )
      );
      setXStatus((prev) =>
        prev ? { ...prev, postedToday: prev.postedToday + 1 } : prev
      );
      showToast(
        "ok",
        `X'te paylaşıldı${json.mediaUploaded ? " (16:9 görselli + yanıt linkli)" : " (metin + yanıt linkli)"}!`
      );
    } catch {
      showToast("err", "X paylaşımı sırasında bağlantı hatası oluştu.");
    } finally {
      setXPostingId(null);
    }
  };

  useEffect(() => {
    if (authenticated) {
      void loadAllData();
    }
  }, [authenticated, loadAllData]);

  // Giriş
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || loginLoading) return;
    setLoginLoading(true);
    setLoginError(null);

    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (res.ok && json.ok) {
        setPassword("");
        setAuthenticated(true);
      } else {
        setLoginError(json.error ?? "Giriş başarısız.");
      }
    } catch {
      setLoginError("Sunucuya bağlanılamadı.");
    } finally {
      setLoginLoading(false);
    }
  };

  // Çıkış
  const handleLogout = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthenticated(false);
    setArticles([]);
    setTools([]);
    setSubscribers([]);
  };

  // Yazı Formu Aç/Sıfırla
  const openNewArticleForm = () => {
    setEditingArticleId(null);
    setArticleSlugTouched(false);
    setArtTitle("");
    setArtSlug("");
    setArtSection("nabiz");
    setArtAudience("herkes");
    setArtCategory("Modeller");
    setArtSummary("");
    setArtContent("");
    setArtTechSummary("");
    setArtTechContent("");
    setArtEditorLayer("simple");
    setArtSourceName("");
    setArtSourceUrl("");
    setArtCoverImage("/images/editorial-edge.jpg");
    setArtCoverBroken(false);
    setArtStatus("draft");
    setArtDistribution(null);
    setReviseDirective("");
    setReviseSaveAsRule(false);
    setArticleFormOpen(true);
  };

  const openEditArticleForm = (a: RawArticle) => {
    const sec = inferArticleSection(a);
    const aud = inferArticleAudience(a);
    setEditingArticleId(a.id);
    setArticleSlugTouched(true);
    setArtTitle(a.title ?? "");
    setArtSlug(a.slug ?? "");
    setArtSection(sec);
    setArtAudience(aud);
    setArtCategory(
      a.category ?? (sec === "atolye" ? "Günlük Hayat" : "Modeller")
    );
    setArtSummary(a.summary_simple ?? a.summary ?? a.subtitle ?? a.simple?.tldr ?? "");
    setArtContent(extractArticleContent(a));
    setArtTechSummary(a.technical_summary ?? a.technical?.executiveSummary ?? "");
    setArtTechContent(a.technical_content ?? a.technical?.deepAnalysis ?? "");
    setArtEditorLayer("simple");
    setArtSourceName(a.source_name ?? a.agent_meta?.compiledBy ?? "");
    setArtSourceUrl(a.source_url ?? "");
    setArtCoverImage(
      a.cover_image ?? a.cover_image_url ?? "/images/editorial-edge.jpg"
    );
    setArtCoverBroken(false);
    setArtStatus(a.status === "published" ? "published" : "draft");
    setArtDistribution(a.distribution ?? a.agent_meta?.distribution ?? null);
    setReviseDirective("");
    setReviseSaveAsRule(false);
    setArticleFormOpen(true);
  };

  const handleReviseWithDirective = async () => {
    if (!editingArticleId || revisingArticle) return;
    const cleaned = reviseDirective.trim();
    if (cleaned.length < 6) {
      showToast("err", "Lütfen en az 6 karakterlik net bir GYY direktifi yazın.");
      return;
    }

    setRevisingArticle(true);
    try {
      const res = await fetch("/api/admin/articles/revise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          articleId: editingArticleId,
          directive: cleaned,
          saveAsRule: reviseSaveAsRule,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        article?: RawArticle;
        usedModel?: string;
        reporterSlug?: string;
        reResearched?: boolean;
        ruleSaved?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.article) {
        showToast("err", json.error ?? "Yayın masası revizyonu tamamlanamadı.");
        return;
      }

      const updated = json.article;
      setArtTitle(updated.title ?? artTitle);
      setArtSummary(
        updated.summary_simple ?? updated.summary ?? updated.subtitle ?? updated.simple?.tldr ?? artSummary
      );
      setArtContent(extractArticleContent(updated));
      setArtTechSummary(
        updated.technical_summary ?? updated.technical?.executiveSummary ?? artTechSummary
      );
      setArtTechContent(
        updated.technical_content ?? updated.technical?.deepAnalysis ?? artTechContent
      );
      setReviseDirective("");
      setReviseSaveAsRule(false);
      await loadAllData();

      const extraNotes = [
        json.usedModel ? `Model: ${json.usedModel}` : "",
        json.reResearched ? "Kerem kaynağı yeniden taradı" : "",
        json.ruleSaved ? `${json.reporterSlug ?? "yazar"} kalıcı kuralına eklendi` : "",
      ]
        .filter(Boolean)
        .join(" • ");

      showToast(
        "ok",
        `Yazı GYY direktifiyle revize edildi.${extraNotes ? ` (${extraNotes})` : ""}`
      );
    } catch {
      showToast("err", "Revize isteği sırasında ağ hatası oluştu.");
    } finally {
      setRevisingArticle(false);
    }
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!artTitle.trim() || savingArticle) return;
    setSavingArticle(true);

    try {
      const method = editingArticleId ? "PATCH" : "POST";
      const res = await fetch("/api/admin/articles", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingArticleId ? { id: editingArticleId } : {}),
          title: artTitle,
          slug: artSlug || slugifyTr(artTitle),
          section: artSection,
          audience: artAudience,
          category: artCategory,
          summary: artSummary,
          content: artContent,
          technical_summary: artTechSummary,
          technical_content: artTechContent,
          source_name: artSourceName,
          source_url: artSourceUrl,
          cover_image: artCoverImage,
          status: artStatus,
        }),
      });
      const json = (await res.json()) as { article?: RawArticle; error?: string };
      if (!res.ok) {
        showToast("err", json.error ?? "Yazı kaydedilemedi.");
        return;
      }

      setArticleFormOpen(false);
      showToast(
        "ok",
        editingArticleId ? "Yazı güncellendi." : "Yeni yazı başarıyla eklendi."
      );
      await loadAllData();
    } catch {
      showToast("err", "Yazı kaydedilirken ağ hatası oluştu.");
    } finally {
      setSavingArticle(false);
    }
  };

  const handleToggleArticlePin = async (a: RawArticle) => {
    const nextPinned = !Boolean(a.is_pinned);
    setBusyId(a.id);
    try {
      const res = await fetch("/api/admin/articles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: a.id, is_pinned: nextPinned }),
      });
      const json = (await res.json()) as { article?: RawArticle; error?: string };
      if (!res.ok) {
        showToast("err", json.error ?? "Sabitleme durumu güncellenemedi.");
        return;
      }
      setArticles((prev) =>
        prev.map((item) => {
          if (item.id === a.id) {
            return { ...item, ...(json.article ?? {}), is_pinned: nextPinned };
          }
          return nextPinned ? { ...item, is_pinned: false } : item;
        })
      );
      showToast(
        "ok",
        nextPinned
          ? "Yazı ana sayfa baş manşetine sabitlendi."
          : "Yazının sabitliği kaldırıldı."
      );
    } catch {
      showToast("err", "Sabitleme değiştirilirken hata oluştu.");
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleArticleStatus = async (a: RawArticle) => {
    const nextStatus = a.status === "published" ? "draft" : "published";
    setBusyId(a.id);
    try {
      const res = await fetch("/api/admin/articles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: a.id, status: nextStatus }),
      });
      const json = (await res.json()) as { article?: RawArticle; error?: string };
      if (!res.ok) {
        showToast("err", json.error ?? "Durum güncellenemedi.");
        return;
      }
      setArticles((prev) =>
        prev.map((item) =>
          item.id === a.id
            ? {
                ...item,
                ...(json.article ?? {}),
                status: nextStatus,
              }
            : item
        )
      );
      showToast(
        "ok",
        nextStatus === "published" ? "Yazı yayına alındı." : "Yazı taslağa çekildi."
      );
    } catch {
      showToast("err", "Durum değiştirilirken hata oluştu.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteArticle = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/articles?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        showToast("err", json.error ?? "Yazı silinemedi.");
        return;
      }
      setArticles((prev) => prev.filter((a) => a.id !== id));
      setConfirmDeleteId(null);
      showToast("ok", "Yazı kalıcı olarak silindi.");
    } catch {
      showToast("err", "Silme sırasında ağ hatası oluştu.");
    } finally {
      setBusyId(null);
    }
  };

  // Araç Formu Aç/Sıfırla
  const openNewToolForm = () => {
    setEditingToolId(null);
    setToolSlugTouched(false);
    setToolName("");
    setToolSlug("");
    setToolMaker("");
    setToolTagline("");
    setToolCategory("Sohbet");
    setToolPricing("Freemium");
    setToolScore("9.0");
    setToolUrl("https://");
    setToolStatus("published");
    setToolFormOpen(true);
  };

  const openEditToolForm = (t: RawTool) => {
    setEditingToolId(t.id);
    setToolSlugTouched(true);
    setToolName(t.name ?? "");
    setToolSlug(t.slug ?? "");
    setToolMaker(t.maker ?? "");
    setToolTagline(t.tagline ?? t.description ?? "");
    setToolCategory(t.categories?.[0] ?? t.category ?? "Sohbet");
    setToolPricing(t.pricing ?? "Freemium");
    setToolScore(String(t.turkish_score ?? 8.5));
    setToolUrl(t.url ?? "https://");
    setToolStatus(t.status === "published" ? "published" : "draft");
    setToolFormOpen(true);
  };

  const handleSaveTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toolName.trim() || savingTool) return;
    setSavingTool(true);

    try {
      const method = editingToolId ? "PATCH" : "POST";
      const res = await fetch("/api/admin/tools", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingToolId ? { id: editingToolId } : {}),
          name: toolName,
          slug: toolSlug || slugifyTr(toolName),
          maker: toolMaker || "Bağımsız",
          tagline: toolTagline,
          description: toolTagline,
          category: toolCategory,
          categories: [toolCategory],
          pricing: toolPricing,
          turkish_score: Number(toolScore),
          url: toolUrl,
          status: toolStatus,
        }),
      });
      const json = (await res.json()) as { tool?: RawTool; error?: string };
      if (!res.ok) {
        showToast("err", json.error ?? "Araç kaydedilemedi.");
        return;
      }

      setToolFormOpen(false);
      showToast("ok", editingToolId ? "Araç güncellendi." : "Yeni araç dizine eklendi.");
      await loadAllData();
    } catch {
      showToast("err", "Araç kaydedilirken ağ hatası oluştu.");
    } finally {
      setSavingTool(false);
    }
  };

  const handleToggleToolStatus = async (t: RawTool) => {
    const nextStatus = t.status === "published" ? "draft" : "published";
    setBusyId(t.id);
    try {
      const res = await fetch("/api/admin/tools", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: t.id, status: nextStatus }),
      });
      const json = (await res.json()) as { tool?: RawTool; error?: string };
      if (!res.ok) {
        showToast("err", json.error ?? "Araç durumu güncellenemedi.");
        return;
      }
      setTools((prev) =>
        prev.map((item) =>
          item.id === t.id ? { ...item, ...(json.tool ?? {}), status: nextStatus } : item
        )
      );
      showToast(
        "ok",
        nextStatus === "published" ? "Araç yayına alındı." : "Araç taslağa çekildi."
      );
    } catch {
      showToast("err", "Durum değiştirilirken hata oluştu.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTool = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/tools?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        showToast("err", json.error ?? "Araç silinemedi.");
        return;
      }
      setTools((prev) => prev.filter((t) => t.id !== id));
      setConfirmDeleteId(null);
      showToast("ok", "Araç silindi.");
    } catch {
      showToast("err", "Araç silinirken hata oluştu.");
    } finally {
      setBusyId(null);
    }
  };

  // CSV İndirme (Excel Türkçe uyumlu UTF-8 BOM)
  const handleDownloadCsv = () => {
    const header = ["E-posta", "Derinlik Tercihi", "Kayıt Tarihi"];
    const rows = subscribers.map((s) => [
      escapeCsvCell(s.email),
      escapeCsvCell(s.audience_pref ?? s.preference ?? "Belirtilmedi"),
      escapeCsvCell(s.created_at ?? ""),
    ]);
    const csvContent =
      "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `superzeka-uyeler-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("ok", `${subscribers.length} üye CSV olarak indirildi.`);
  };

  const filteredArticles = useMemo(() => {
    return articles.filter((a) => {
      if (articleFilter === "nabiz") return inferArticleSection(a) === "nabiz";
      if (articleFilter === "atolye") return inferArticleSection(a) === "atolye";
      if (articleFilter === "published") return a.status === "published";
      if (articleFilter === "draft") return a.status !== "published";
      return true;
    });
  }, [articles, articleFilter]);

  const audienceStats = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of subscribers) {
      const key = s.audience_pref ?? s.preference ?? "Belirtilmedi";
      map[key] = (map[key] ?? 0) + 1;
    }
    return Object.entries(map);
  }, [subscribers]);

  // =========================================================================
  // OTURUM YOKSA: YALNIZCA ŞİFRE GİRİŞ EKRANI
  // =========================================================================
  if (!authenticated) {
    return (
      <div className="mx-auto flex min-h-[72vh] max-w-7xl items-center justify-center border-x border-[var(--grid-line)] px-4 py-16">
        <div className="w-full max-w-md border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] p-7 sm:p-9">
          <div className="flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Lock className="h-3.5 w-3.5" />
            <span>SüperZeka.club • Editör Masası</span>
          </div>

          <h1 className="mt-3 font-display text-3xl font-bold tracking-[-0.03em]">
            Yönetici Girişi
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            Yazı, araç dizini ve kulüp üye yönetimine erişmek için yönetici şifresini girin.
          </p>

          {!adminConfigured && (
            <div className="mt-4 flex items-start gap-2.5 border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Sunucuda <code className="font-mono">ADMIN_PASSWORD</code> ortam değişkeni
                henüz tanımlanmamış.
              </span>
            </div>
          )}

          {loginError && (
            <div className="mt-4 flex items-start gap-2.5 border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-password"
                className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)] mb-1.5"
              >
                Yönetici Şifresi
              </label>
              <input
                id="admin-password"
                type="password"
                required
                autoFocus
                disabled={loginLoading}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="flex w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-70"
            >
              {loginLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Doğrulanıyor...</span>
                </>
              ) : (
                <span>Panele Giriş Yap</span>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // OTURUM AÇIK: 3 SEKMELİ YÖNETİM PANELİ
  // =========================================================================
  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Üst Başlık & Kontroller */}
      <header className="border-b border-[var(--grid-line)]">
        <div className="flex flex-col gap-4 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              <span className="h-2 w-2 bg-[var(--accent)]" />
              <span>YÖNETİM MASASI • CANLI SUPABASE</span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl">
              SüperZeka.club Kontrol Paneli
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAllData()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? "animate-spin" : ""}`} />
              <span>Yenile</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Çıkış</span>
            </button>
          </div>
        </div>

        {/* 7 Ana Sekme Çubuğu */}
        <div
          className="grid grid-cols-2 divide-y divide-[var(--grid-line)] border-t border-[var(--grid-line)] sm:grid-cols-4 lg:grid-cols-7 lg:divide-x lg:divide-y-0"
          role="tablist"
        >
          {(
            [
              {
                id: "articles",
                label: "Yazılar",
                badge: String(articles.length),
                icon: FileText,
                accentBadge: false,
              },
              {
                id: "tools",
                label: "Dizin",
                badge: String(tools.length),
                icon: Compass,
                accentBadge: false,
              },
              {
                id: "subscribers",
                label: "Üyeler",
                badge: String(subscribersTotal),
                icon: Users,
                accentBadge: false,
              },
              {
                id: "community",
                label: "Topluluk",
                badge:
                  communityCounts && communityCounts.pending > 0
                    ? `${communityCounts.pending}!`
                    : communityCounts !== null
                      ? String(communityCounts.total)
                      : "0",
                icon: MessageSquare,
                accentBadge: Boolean(communityCounts && communityCounts.pending > 0),
              },
              {
                id: "agent",
                label: "Ajan Masası",
                badge: "AI",
                icon: Sparkles,
                accentBadge: true,
              },
              {
                id: "roster",
                label: "Ajan Kadrosu",
                badge: rosterCount !== null ? String(rosterCount) : "12",
                icon: Bot,
                accentBadge: true,
              },
              {
                id: "sources",
                label: "Kaynaklar",
                badge: sourcesCount !== null ? String(sourcesCount) : "RSS",
                icon: Rss,
                accentBadge: false,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center justify-between gap-2 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider truncate">
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${active ? "text-[var(--accent)]" : ""}`}
                  />
                  <span className="truncate">{tab.label}</span>
                </span>
                <span
                  className={`shrink-0 border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    tab.accentBadge
                      ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--grid-line)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  {tab.badge}
                </span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Yapılandırma Uyarısı / Bildirim */}
      {!supabaseAdminConfigured && (
        <div className="flex items-start gap-2.5 border-b border-[var(--grid-line)] bg-amber-500/10 px-6 py-3.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> veya{" "}
            <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> tanımlı değil;
            veritabanı işlemleri env eklendikten sonra aktif olur.
          </span>
        </div>
      )}

      {toast && (
        <div
          className={`flex items-center justify-between border-b border-[var(--grid-line)] px-6 py-3 text-xs font-medium animate-content-fade ${
            toast.kind === "ok"
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "bg-red-500/10 text-red-700 dark:text-red-300"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {toast.kind === "ok" ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <AlertCircle className="h-4 w-4" />
            )}
            {toast.text}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* X Otomasyonu Durum Kutusu */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-3">
        <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 fill-current"
              aria-hidden="true"
            >
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
            <span>X Otomasyonu</span>
          </span>

          {xStatus?.connected ? (
            <span className="border border-emerald-600/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Bağlı • {xStatus.accountHandle ?? "@SuperZekaClub"}
            </span>
          ) : xStatus?.tableMissing ? (
            <span className="border border-amber-600/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              SQL Migration Gerekli
            </span>
          ) : (
            <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Bağlı Değil
            </span>
          )}

          {xStatus && (
            <span className="text-[10.5px] text-[var(--text-muted)]">
              Bugün: <strong className="text-[var(--text-primary)]">{xStatus.postedToday}/{xStatus.dailyLimit}</strong>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {xStatus?.connected && (
            <button
              type="button"
              disabled={xToggling}
              onClick={() => void handleToggleXAutoPost()}
              className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50 ${
                xStatus.autoPostEnabled
                  ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white"
                  : "border-[var(--grid-line)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {xToggling && <Loader2 className="h-3 w-3 animate-spin" />}
              <span>
                Otomatik: {xStatus.autoPostEnabled ? "AÇIK" : "KAPALI"}
              </span>
            </button>
          )}

          <a
            href="/api/x/auth"
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--text-primary)] bg-[var(--text-primary)] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors"
          >
            <span>{xStatus?.connected ? "X Hesabını Yenile" : "X Hesabını Bağla"}</span>
          </a>
        </div>
      </div>

      {/* =================================================================== */}
      {/* SEKME 1: YAZILAR (NABIZ & ATÖLYE)                                    */}
      {/* =================================================================== */}
      {activeTab === "articles" && (
        <section>
          {/* Alt Araç Çubuğu */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] px-6 py-4">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "Tümü" },
                  { id: "nabiz", label: "Nabız" },
                  { id: "atolye", label: "Atölye" },
                  { id: "published", label: "Yayında" },
                  { id: "draft", label: "Taslak" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setArticleFilter(f.id)}
                  className={`border px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                    articleFilter === f.id
                      ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                      : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={openNewArticleForm}
              className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Yeni Yazı</span>
            </button>
          </div>

          {/* Yeni / Düzenle Yazı Formu */}
          {articleFormOpen && (
            <form
              onSubmit={handleSaveArticle}
              className="border-b border-[var(--grid-line)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-5 animate-content-fade"
            >
              <div className="flex items-center justify-between border-b border-[var(--grid-line)] pb-4">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                    {editingArticleId ? "Yazıyı Düzenle" : "Yeni Yazı Oluştur"}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold">
                    {editingArticleId ? artTitle || "Yazı Güncelleme" : "Nabız veya Atölye İçeriği"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setArticleFormOpen(false)}
                  className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  aria-label="Formu kapat"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Başlık *
                  </label>
                  <input
                    type="text"
                    required
                    value={artTitle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setArtTitle(val);
                      if (!articleSlugTouched) {
                        setArtSlug(slugifyTr(val));
                      }
                    }}
                    placeholder="Örn: Yerel AI Modelleri İçin Yeni Sıkıştırma Mimarisi"
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Slug (Türkçe Uyumlu Otomatik)
                  </label>
                  <input
                    type="text"
                    value={artSlug}
                    onChange={(e) => {
                      setArticleSlugTouched(true);
                      setArtSlug(e.target.value);
                    }}
                    placeholder="yerel-ai-modelleri-icin-yeni-sikistirma"
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Bölüm
                  </label>
                  <select
                    value={artSection}
                    onChange={(e) => {
                      const sec = e.target.value as "nabiz" | "atolye";
                      setArtSection(sec);
                      setArtCategory(sec === "atolye" ? "Günlük Hayat" : "Modeller");
                    }}
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="nabiz">Nabız (Haber)</option>
                    <option value="atolye">Atölye (Rehber)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Hedef Kitle
                  </label>
                  <select
                    value={artAudience}
                    onChange={(e) =>
                      setArtAudience(e.target.value as "herkes" | "genc" | "teknik")
                    }
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="herkes">Herkes İçin (herkes)</option>
                    <option value="genc">Genç Üretici (genc)</option>
                    <option value="teknik">Derin Analiz (teknik)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Kategori
                  </label>
                  <select
                    value={artCategory}
                    onChange={(e) => setArtCategory(e.target.value)}
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  >
                    {artSection === "nabiz" ? (
                      <>
                        <option value="Modeller">Modeller</option>
                        <option value="Girişim">Girişim</option>
                        <option value="Türkiye">Türkiye</option>
                        <option value="Donanım">Donanım</option>
                      </>
                    ) : (
                      <>
                        <option value="Günlük Hayat">Günlük Hayat</option>
                        <option value="Üretim Masası">Üretim Masası</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Yayın Durumu
                  </label>
                  <select
                    value={artStatus}
                    onChange={(e) =>
                      setArtStatus(e.target.value as "draft" | "published")
                    }
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="draft">Taslak (draft)</option>
                    <option value="published">Yayında (published)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                  Özet
                </label>
                <textarea
                  rows={2}
                  value={artSummary}
                  onChange={(e) => setArtSummary(e.target.value)}
                  placeholder="Yazının 1-2 cümlelik net özeti..."
                  className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="border border-[var(--grid-line)] bg-[var(--bg-canvas)]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2">
                  <div
                    role="tablist"
                    aria-label="İçerik katmanı seçici"
                    className="inline-flex border border-[var(--grid-line)] bg-[var(--bg-canvas)] p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={artEditorLayer === "simple"}
                      onClick={() => setArtEditorLayer("simple")}
                      className={`px-3 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                        artEditorLayer === "simple"
                          ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      01 Sade Anlatım (
                      {artContent.trim() ? artContent.trim().split(/\s+/).length : 0}w)
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={artEditorLayer === "technical"}
                      onClick={() => setArtEditorLayer("technical")}
                      className={`px-3 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                        artEditorLayer === "technical"
                          ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      02 Derin Analiz (
                      {artTechContent.trim() ? artTechContent.trim().split(/\s+/).length : 0}w)
                    </button>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Her iki katman birlikte kaydedilir
                  </span>
                </div>

                {artEditorLayer === "simple" ? (
                  <div className="p-3.5">
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                      01 Sade Anlatım İçeriği (Paragrafları boş satırla ayırın • Markdown destekli)
                    </label>
                    <textarea
                      rows={8}
                      value={artContent}
                      onChange={(e) => setArtContent(e.target.value)}
                      placeholder="Sade Anlatım katmanının tam içeriğini buraya girin..."
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm leading-relaxed focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="space-y-3 p-3.5">
                    <div>
                      <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                        02 Derin Analiz Yönetici Özeti (technical_summary)
                      </label>
                      <textarea
                        rows={2}
                        value={artTechSummary}
                        onChange={(e) => setArtTechSummary(e.target.value)}
                        placeholder="Derin Analiz sekmesinin üstünde görünen 2-3 cümlelik yönetici özeti..."
                        className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm leading-relaxed focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                        02 Derin Analiz Gövdesi (technical_content • Markdown, tablo ve grafik destekli)
                      </label>
                      <textarea
                        rows={10}
                        value={artTechContent}
                        onChange={(e) => setArtTechContent(e.target.value)}
                        placeholder="Derin Analiz katmanının tam Markdown metnini buraya girin..."
                        className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 font-mono text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Kaynak Adı
                  </label>
                  <input
                    type="text"
                    value={artSourceName}
                    onChange={(e) => setArtSourceName(e.target.value)}
                    placeholder="Örn: ArXiv / Anthropic Blog"
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Kaynak URL
                  </label>
                  <input
                    type="url"
                    value={artSourceUrl}
                    onChange={(e) => setArtSourceUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Kapak Görseli
                  </label>
                  <div className="mb-2.5 overflow-hidden border border-[var(--grid-line)] bg-[var(--bg-canvas)] aspect-video">
                    {artCoverImage.trim() && !artCoverBroken ? (
                      <img
                        src={artCoverImage.trim()}
                        alt={artTitle || "Canlı 16:9 kapak önizlemesi"}
                        onError={() => setArtCoverBroken(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-4 text-center font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        <span>16:9 Kapak Önizlemesi Yok / Yüklenemedi</span>
                        <span className="text-[9px] opacity-75">
                          Geçerli bir görsel URL&apos;si girin veya İpek ile üretin
                        </span>
                      </div>
                    )}
                  </div>
                  <input
                    type="text"
                    value={artCoverImage}
                    onChange={(e) => {
                      setArtCoverImage(e.target.value);
                      setArtCoverBroken(false);
                    }}
                    placeholder="/images/editorial-edge.jpg veya https://..."
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {COVER_PRESETS.map((preset) => (
                      <button
                        key={preset.path}
                        type="button"
                        onClick={() => {
                          setArtCoverImage(preset.path);
                          setArtCoverBroken(false);
                        }}
                        className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* GYY — Yayın Masasına Direktif Ver (Prompt ile Revize) */}
              {editingArticleId && (
                <div className="space-y-3 border border-[var(--accent)]/40 bg-[var(--bg-canvas)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--grid-line)] pb-2.5">
                    <div className="flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Yayın Masasına Direktif Ver (Prompt ile Revize)</span>
                    </div>
                    <span className="font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
                      Claude Sonnet 5 • İlgili Masa Yazarı
                    </span>
                  </div>

                  <textarea
                    rows={3}
                    disabled={revisingArticle}
                    value={reviseDirective}
                    onChange={(e) => setReviseDirective(e.target.value)}
                    placeholder='Örn: "Girişi basın bülteni gibi yazmışsınız, daha vurucu aç; arXiv şemasını Derin Analiz bölümüne ekle ve fiyat kıyaslamasını netleştir."'
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                  />

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        disabled={revisingArticle}
                        checked={reviseSaveAsRule}
                        onChange={(e) => setReviseSaveAsRule(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[var(--accent)]"
                      />
                      <span>
                        Bu direktifi ilgili yazarın kalıcı{" "}
                        <code className="font-mono text-[11px] text-[var(--text-primary)]">
                          agent_rules
                        </code>{" "}
                        kuralı olarak da kaydet
                      </span>
                    </label>

                    <button
                      type="button"
                      disabled={revisingArticle || reviseDirective.trim().length < 6}
                      onClick={() => void handleReviseWithDirective()}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[2px] bg-[var(--accent)] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {revisingArticle ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Yayın Masası Revize Ediyor...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Yayın Masasına Gönder &amp; Revize Et</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Ece — Sosyal Medya & Bülten Dağıtım Kutusu */}
              {artDistribution &&
                ((artDistribution.x_thread && artDistribution.x_thread.length > 0) ||
                  artDistribution.linkedin_post ||
                  artDistribution.newsletter_spot) && (
                  <div className="space-y-4 border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--grid-line)] pb-3">
                      <div className="flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>
                          {artDistribution.generated_by || "Ece"} • Sosyal Medya & Bülten Dağıtım
                          Kutusu
                        </span>
                      </div>
                      {artDistribution.used_model && (
                        <span className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[9.5px] text-[var(--text-muted)]">
                          {artDistribution.used_model}
                        </span>
                      )}
                    </div>

                    {/* X (Twitter) 3-4 Tweet Akışı */}
                    {artDistribution.x_thread && artDistribution.x_thread.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                            X (Twitter) Akışı ({artDistribution.x_thread.length} Tweet)
                          </span>
                          <CopyButton
                            text={artDistribution.x_thread
                              .map((t, idx) => `${idx + 1}/${artDistribution.x_thread!.length} ${t}`)
                              .join("\n\n")}
                            label="Tüm Akışı Kopyala"
                          />
                        </div>
                        <div className="space-y-2">
                          {artDistribution.x_thread.map((tweet, idx) => (
                            <div
                              key={idx}
                              className="flex items-start justify-between gap-3 border border-[var(--grid-line)] bg-[var(--bg-surface)] p-3"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="font-mono text-[9.5px] font-bold text-[var(--accent)]">
                                  TWEET {idx + 1}/{artDistribution.x_thread!.length}
                                </span>
                                <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-primary)]">
                                  {tweet}
                                </p>
                              </div>
                              <CopyButton text={tweet} label="Kopyala" className="shrink-0" />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* LinkedIn Paylaşımı */}
                    {artDistribution.linkedin_post && (
                      <div className="space-y-2 border-t border-[var(--grid-line)] pt-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                            LinkedIn Paylaşım Metni
                          </span>
                          <CopyButton
                            text={artDistribution.linkedin_post}
                            label="LinkedIn'i Kopyala"
                          />
                        </div>
                        <div className="border border-[var(--grid-line)] bg-[var(--bg-surface)] p-3.5">
                          <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-primary)]">
                            {artDistribution.linkedin_post}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Bülten Spotu */}
                    {artDistribution.newsletter_spot && (
                      <div className="space-y-2 border-t border-[var(--grid-line)] pt-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                            Bülten Spotu (2 Cümle)
                          </span>
                          <CopyButton
                            text={artDistribution.newsletter_spot}
                            label="Spotu Kopyala"
                          />
                        </div>
                        <div className="border border-[var(--grid-line)] bg-[var(--bg-surface)] p-3.5">
                          <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                            {artDistribution.newsletter_spot}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

              <div className="flex items-center justify-end gap-2.5 border-t border-[var(--grid-line)] pt-4">
                <button
                  type="button"
                  onClick={() => setArticleFormOpen(false)}
                  className="rounded-[2px] border border-[var(--grid-line)] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={savingArticle}
                  className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-5 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingArticle && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingArticleId ? "Değişiklikleri Kaydet" : "Yazıyı Kaydet"}</span>
                </button>
              </div>
            </form>
          )}

          {/* Yazı Listesi */}
          {loadingData && articles.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-16 font-mono text-xs text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
              <span>Yazılar yükleniyor...</span>
            </div>
          ) : filteredArticles.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="font-display text-lg font-bold">Henüz kayıtlı yazı yok</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Yukarıdaki &ldquo;Yeni Yazı&rdquo; butonuyla ilk Nabız veya Atölye içeriğini
                ekleyebilirsin.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--grid-line)]">
              {filteredArticles.map((article) => {
                const isPublished = article.status === "published";
                const sec = inferArticleSection(article);
                const aud = inferArticleAudience(article);
                const busy = busyId === article.id;
                const coverPreview =
                  article.cover_image_url || article.cover_image || null;

                return (
                  <div
                    key={article.id}
                    className="arch-cell flex flex-col gap-4 px-6 py-5 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-4">
                      {coverPreview && (
                        <img
                          src={coverPreview}
                          alt={article.title || "Kapak görseli"}
                          className="hidden sm:block h-14 w-24 shrink-0 border border-[var(--grid-line)] bg-[#070709] object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
                          <span
                            className={`border px-2 py-0.5 font-semibold ${
                              isPublished
                                ? "border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "border-[var(--grid-line)] bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                            }`}
                          >
                            {isPublished ? "Yayında" : "Taslak"}
                          </span>
                          {article.is_pinned && (
                            <span className="inline-flex items-center gap-1 border border-[var(--accent)] bg-[var(--accent)] px-2 py-0.5 font-semibold text-white">
                              <Pin className="h-2.5 w-2.5" />
                              Sabit
                            </span>
                          )}
                          <span className="border border-[var(--grid-line)] px-2 py-0.5 text-[var(--text-primary)]">
                            {sec === "atolye" ? "Atölye" : "Nabız"}
                          </span>
                          {(article.cover_image?.startsWith("http") || article.cover_image_url) && (
                            <span className="border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent)]">
                              İpek Kapak
                            </span>
                          )}
                          {(article.distribution || article.agent_meta?.distribution) && (
                            <span className="border border-sky-600/35 bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-700 dark:text-sky-400">
                              Ece Dağıtım
                            </span>
                          )}
                          {(article.x_posted_at || article.x_tweet_id) && (
                            article.x_tweet_id ? (
                              <a
                                href={`https://x.com/i/status/${article.x_tweet_id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 border border-[var(--text-primary)]/40 bg-[var(--bg-surface)] px-2 py-0.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                              >
                                <span>X&apos;te Yayında</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ) : (
                              <span className="border border-[var(--text-primary)]/40 bg-[var(--bg-surface)] px-2 py-0.5 font-semibold text-[var(--text-primary)]">
                                X&apos;te Paylaşıldı
                              </span>
                            )
                          )}
                          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                            <Eye className="h-3 w-3" />
                            {article.views ?? 0}
                          </span>
                          <span className="text-[var(--text-muted)]">•</span>
                          <span className="text-[var(--text-muted)]">
                            Kitle: {aud}
                          </span>
                          <span className="text-[var(--text-muted)]">•</span>
                          <span className="text-[var(--text-muted)]">
                            {formatDate(article.published_at ?? article.created_at)}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center gap-2">
                          <h3 className="truncate font-display text-base font-bold text-[var(--text-primary)]">
                            {article.title || "Başlıksız"}
                          </h3>
                          {isPublished && article.slug && (
                            <Link
                              href={`/${sec}/${article.slug}`}
                              target="_blank"
                              className="shrink-0 text-[var(--text-muted)] hover:text-[var(--accent)]"
                              title="Canlı sayfada aç"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          )}
                        </div>

                        <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-muted)]">
                          /{sec}/{article.slug}
                        </p>
                      </div>
                    </div>

                    {/* Aksiyonlar */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isPublished && !article.x_posted_at && !article.x_tweet_id && (
                        <button
                          type="button"
                          disabled={busy || xPostingId === article.id}
                          onClick={() => void handlePostArticleToX(article)}
                          title="X API v2 ile kapak görseli + yanıt linkiyle paylaş"
                          className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--text-primary)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:bg-[var(--text-primary)] hover:text-[var(--bg-canvas)] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {xPostingId === article.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Send className="h-3 w-3" />
                          )}
                          <span>X&apos;te Paylaş (Test)</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleArticlePin(article)}
                        className={`inline-flex items-center gap-1 rounded-[2px] border px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50 ${
                          article.is_pinned
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
                            : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                        }`}
                      >
                        <Pin className="h-3 w-3" />
                        <span>{article.is_pinned ? "Sabitliği Kaldır" : "Sabitle"}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleArticleStatus(article)}
                        className={`rounded-[2px] border px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50 ${
                          isPublished
                            ? "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
                            : "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
                        }`}
                      >
                        {isPublished ? "Taslağa Çek" : "Yayınla"}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditArticleForm(article)}
                        className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Düzenle</span>
                      </button>

                      {confirmDeleteId === article.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteArticle(article.id)}
                            className="rounded-[2px] bg-red-600 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase text-white hover:bg-red-700 cursor-pointer"
                          >
                            Onayla
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-[2px] border border-[var(--grid-line)] px-2 py-1.5 font-mono text-[10.5px] text-[var(--text-muted)] cursor-pointer"
                          >
                            İptal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(article.id)}
                          className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[10.5px] text-[var(--text-muted)] hover:border-red-500 hover:text-red-600 cursor-pointer"
                          aria-label="Yazıyı sil"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* SEKME 2: DİZİN (ARAÇLAR)                                            */}
      {/* =================================================================== */}
      {activeTab === "tools" && (
        <section>
          <div className="flex items-center justify-between gap-3 border-b border-[var(--grid-line)] px-6 py-4">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              {tools.length} kayıtlı yapay zeka aracı
            </span>

            <button
              type="button"
              onClick={openNewToolForm}
              className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Yeni Araç</span>
            </button>
          </div>

          {toolFormOpen && (
            <form
              onSubmit={handleSaveTool}
              className="border-b border-[var(--grid-line)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-5 animate-content-fade"
            >
              <div className="flex items-center justify-between border-b border-[var(--grid-line)] pb-4">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                    {editingToolId ? "Aracı Düzenle" : "Dizine Yeni Araç Ekle"}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold">
                    {editingToolId ? toolName : "Model / Araç Bilgileri"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setToolFormOpen(false)}
                  className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Araç Adı *
                  </label>
                  <input
                    type="text"
                    required
                    value={toolName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setToolName(val);
                      if (!toolSlugTouched) setToolSlug(slugifyTr(val));
                    }}
                    placeholder="Örn: Claude 4.5 Sonnet"
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Slug (Otomatik)
                  </label>
                  <input
                    type="text"
                    value={toolSlug}
                    onChange={(e) => {
                      setToolSlugTouched(true);
                      setToolSlug(e.target.value);
                    }}
                    placeholder="claude-4-5-sonnet"
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Üretici (Maker)
                  </label>
                  <input
                    type="text"
                    value={toolMaker}
                    onChange={(e) => setToolMaker(e.target.value)}
                    placeholder="Örn: Anthropic / Google"
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                  Kısa Açıklama
                </label>
                <textarea
                  rows={2}
                  value={toolTagline}
                  onChange={(e) => setToolTagline(e.target.value)}
                  placeholder="Bu araç neyi en iyi yapıyor? Kısa ve net özet..."
                  className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Kategori
                  </label>
                  <select
                    value={toolCategory}
                    onChange={(e) => setToolCategory(e.target.value)}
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
                    value={toolPricing}
                    onChange={(e) => setToolPricing(e.target.value)}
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
                    value={toolScore}
                    onChange={(e) => setToolScore(e.target.value)}
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Web URL
                  </label>
                  <input
                    type="url"
                    required
                    value={toolUrl}
                    onChange={(e) => setToolUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Durum
                  </label>
                  <select
                    value={toolStatus}
                    onChange={(e) =>
                      setToolStatus(e.target.value as "draft" | "published")
                    }
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="published">Yayında (published)</option>
                    <option value="draft">Taslak (draft)</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-[var(--grid-line)] pt-4">
                <button
                  type="button"
                  onClick={() => setToolFormOpen(false)}
                  className="rounded-[2px] border border-[var(--grid-line)] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={savingTool}
                  className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-5 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingTool && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingToolId ? "Aracı Güncelle" : "Aracı Kaydet"}</span>
                </button>
              </div>
            </form>
          )}

          {tools.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="font-display text-lg font-bold">Supabase dizininde henüz araç yok</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Yeni araç eklediğinizde canlı `/dizin` sayfası anında veritabanından beslenir.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--grid-line)]">
              {tools.map((tool) => {
                const isPublished = tool.status === "published";
                const busy = busyId === tool.id;
                return (
                  <div
                    key={tool.id}
                    className="arch-cell flex flex-col gap-4 px-6 py-5 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
                        <span
                          className={`border px-2 py-0.5 font-semibold ${
                            isPublished
                              ? "border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : "border-[var(--grid-line)] bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                          }`}
                        >
                          {isPublished ? "Yayında" : "Taslak"}
                        </span>
                        <span className="border border-[var(--grid-line)] px-2 py-0.5">
                          {tool.pricing ?? "Freemium"}
                        </span>
                        <span className="text-[var(--accent)] font-bold">
                          TR: {Number(tool.turkish_score ?? 8.5).toFixed(1)}/10
                        </span>
                        <span className="text-[var(--text-muted)]">
                          • {(tool.categories ?? [tool.category ?? "Sohbet"]).join(", ")}
                        </span>
                      </div>

                      <h3 className="mt-2 font-display text-base font-bold text-[var(--text-primary)]">
                        {tool.name}{" "}
                        <span className="font-mono text-xs font-normal text-[var(--text-muted)]">
                          ({tool.maker ?? "Bağımsız"})
                        </span>
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                        {tool.tagline ?? tool.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleToolStatus(tool)}
                        className={`rounded-[2px] border px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50 ${
                          isPublished
                            ? "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            : "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
                        }`}
                      >
                        {isPublished ? "Taslağa Çek" : "Yayınla"}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditToolForm(tool)}
                        className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Düzenle</span>
                      </button>

                      {confirmDeleteId === tool.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteTool(tool.id)}
                            className="rounded-[2px] bg-red-600 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase text-white cursor-pointer"
                          >
                            Onayla
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-[2px] border border-[var(--grid-line)] px-2 py-1.5 font-mono text-[10.5px] cursor-pointer"
                          >
                            İptal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(tool.id)}
                          className="inline-flex items-center rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-muted)] hover:border-red-500 hover:text-red-600 cursor-pointer"
                          aria-label="Aracı sil"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* SEKME 3: KULÜP ÜYELERİ (SUBSCRIBERS + CSV)                          */}
      {/* =================================================================== */}
      {activeTab === "subscribers" && (
        <section>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--grid-line)] px-6 py-4">
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
              <span className="font-bold text-[var(--text-primary)]">
                TOPLAM: {subscribersTotal} ÜYE
              </span>
              {audienceStats.map(([label, count]) => (
                <span
                  key={label}
                  className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10.5px] text-[var(--text-secondary)]"
                >
                  {label}: <strong>{count}</strong>
                </span>
              ))}
            </div>

            <button
              type="button"
              disabled={subscribers.length === 0}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV İndir</span>
            </button>
          </div>

          {subscribers.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="font-display text-lg font-bold">Henüz kayıtlı kulüp üyesi yok</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                &ldquo;Kulübe Katıl&rdquo; formundan yapılan kayıtlar burada anlık görünür.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--grid-line)] bg-[var(--bg-surface)] font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="px-6 py-3.5">#</th>
                    <th className="px-6 py-3.5">E-Posta</th>
                    <th className="px-6 py-3.5">Derinlik Tercihi</th>
                    <th className="px-6 py-3.5">Kayıt Tarihi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--grid-line)] text-sm">
                  {subscribers.map((sub, idx) => (
                    <tr key={sub.id} className="arch-cell">
                      <td className="px-6 py-3.5 font-mono text-xs text-[var(--text-muted)]">
                        {String(idx + 1).padStart(2, "0")}
                      </td>
                      <td className="px-6 py-3.5 font-medium text-[var(--text-primary)]">
                        {sub.email}
                      </td>
                      <td className="px-6 py-3.5">
                        <span className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)]">
                          {sub.audience_pref ?? sub.preference ?? "Belirtilmedi"}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs text-[var(--text-muted)]">
                        {formatDate(sub.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* =================================================================== */}
      {/* SEKME 4: TOPLULUK MODERASYONU (YORUMLAR & KULÜP PAYLAŞIMLARI)       */}
      {/* =================================================================== */}
      {activeTab === "community" && (
        <AdminCommunityTab
          onToast={showToast}
          onCountsChange={setCommunityCounts}
        />
      )}

      {/* =================================================================== */}
      {/* SEKME 5: AJAN MASASI                                                */}
      {/* =================================================================== */}
      {activeTab === "agent" && (
        <AdminAgentDesk
          geminiConfigured={geminiConfigured}
          onSaved={loadAllData}
          onToast={showToast}
          onEditArticleById={(articleId) => {
            const match = articles.find((a) => a.id === articleId);
            setActiveTab("articles");
            if (match) {
              openEditArticleForm(match);
            }
          }}
        />
      )}

      {/* =================================================================== */}
      {/* SEKME 5: AJAN KADROSU (HİBRİT ROUTER & GERİ BİLDİRİM DEFTERİ)       */}
      {/* =================================================================== */}
      {activeTab === "roster" && (
        <AdminAgentsRoster
          geminiConfigured={geminiConfigured}
          openrouterConfigured={openrouterConfigured}
          deepseekConfigured={deepseekConfigured}
          onToast={showToast}
          onCountChange={setRosterCount}
        />
      )}

      {/* =================================================================== */}
      {/* SEKME 6: KAYNAKLAR (MASALARA GÖRE RSS / RESMİ BLOGLAR)              */}
      {/* =================================================================== */}
      {activeTab === "sources" && (
        <AdminSourcesTab onToast={showToast} onCountChange={setSourcesCount} />
      )}
    </div>
  );
}
