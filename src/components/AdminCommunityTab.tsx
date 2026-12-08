"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  EyeOff,
  Loader2,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";

interface AdminCommentRow {
  id: string;
  article_slug?: string;
  author_name?: string;
  author_role?: string;
  body?: string;
  likes_count?: number;
  status?: string;
  created_at?: string | null;
}

interface AdminClubRow {
  id: string;
  entry_type?: "showcase" | "prompt" | string;
  title?: string;
  summary?: string;
  prompt_text?: string | null;
  tool_used?: string | null;
  category?: string | null;
  author_name?: string;
  author_role?: string;
  likes_count?: number;
  status?: string;
  created_at?: string | null;
}

interface UnifiedCommunityItem {
  table: "article_comments" | "club_entries";
  id: string;
  kindLabel: string;
  titleOrSlug: string;
  body: string;
  extraPrompt?: string | null;
  authorName: string;
  authorRole: string;
  status: "published" | "pending" | "hidden";
  likes: number;
  createdAt: string | null;
}

interface AdminCommunityTabProps {
  onToast: (kind: "ok" | "err", text: string) => void;
  onCountsChange?: (counts: { total: number; pending: number }) => void;
}

function formatShortDate(raw: string | null | undefined): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function normalizeStatus(raw: unknown): "published" | "pending" | "hidden" {
  if (raw === "pending") return "pending";
  if (raw === "hidden") return "hidden";
  return "published";
}

export function AdminCommunityTab({
  onToast,
  onCountsChange,
}: AdminCommunityTabProps) {
  const [comments, setComments] = useState<AdminCommentRow[]>([]);
  const [clubEntries, setClubEntries] = useState<AdminClubRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "pending" | "comments" | "club">("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const loadCommunity = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/community", { cache: "no-store" });
      const json = (await res.json()) as {
        comments?: AdminCommentRow[];
        clubEntries?: AdminClubRow[];
        pendingCount?: number;
        total?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Topluluk kayıtları yüklenemedi.");
        return;
      }
      const nextComments = json.comments ?? [];
      const nextClub = json.clubEntries ?? [];
      setComments(nextComments);
      setClubEntries(nextClub);
      const pending =
        typeof json.pendingCount === "number"
          ? json.pendingCount
          : nextComments.filter((c) => c.status === "pending").length +
            nextClub.filter((e) => e.status === "pending").length;
      onCountsChange?.({ total: nextComments.length + nextClub.length, pending });
    } catch {
      setError("Topluluk verileri alınırken bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  }, [onCountsChange]);

  useEffect(() => {
    void loadCommunity();
  }, [loadCommunity]);

  const unifiedItems = useMemo<UnifiedCommunityItem[]>(() => {
    const commentItems: UnifiedCommunityItem[] = comments.map((c) => ({
      table: "article_comments",
      id: c.id,
      kindLabel: "Makale Yorumu",
      titleOrSlug: c.article_slug ? `/nabiz/${c.article_slug}` : "Makale",
      body: c.body ?? "",
      authorName: c.author_name ?? "Kulüp Okuru",
      authorRole: c.author_role ?? "Okur",
      status: normalizeStatus(c.status),
      likes: typeof c.likes_count === "number" ? c.likes_count : 0,
      createdAt: c.created_at ?? null,
    }));

    const clubItems: UnifiedCommunityItem[] = clubEntries.map((e) => ({
      table: "club_entries",
      id: e.id,
      kindLabel: e.entry_type === "showcase" ? "Kulüp Vitrini" : "Kulüp Promptu",
      titleOrSlug: e.title ?? "Başlıksız Paylaşım",
      body: e.summary ?? "",
      extraPrompt: e.prompt_text,
      authorName: e.author_name ?? "Kulüp Üyesi",
      authorRole: e.author_role ?? "Topluluk Üyesi",
      status: normalizeStatus(e.status),
      likes: typeof e.likes_count === "number" ? e.likes_count : 0,
      createdAt: e.created_at ?? null,
    }));

    // Önce onay bekleyenler (pending), ardından en yeni tarih
    return [...commentItems, ...clubItems].sort((a, b) => {
      const rank = (s: UnifiedCommunityItem["status"]) =>
        s === "pending" ? 0 : s === "published" ? 1 : 2;
      if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
  }, [comments, clubEntries]);

  const pendingCount = useMemo(
    () => unifiedItems.filter((i) => i.status === "pending").length,
    [unifiedItems]
  );

  const visibleItems = useMemo(() => {
    return unifiedItems.filter((item) => {
      if (filter === "pending") return item.status === "pending";
      if (filter === "comments") return item.table === "article_comments";
      if (filter === "club") return item.table === "club_entries";
      return true;
    });
  }, [unifiedItems, filter]);

  const handleUpdateStatus = async (
    item: UnifiedCommunityItem,
    nextStatus: "published" | "hidden"
  ) => {
    const key = `${item.table}:${item.id}:${nextStatus}`;
    setBusyKey(key);
    try {
      const res = await fetch("/api/admin/community", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          table: item.table,
          id: item.id,
          status: nextStatus,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onToast("err", json.error ?? "Durum güncellenemedi.");
        return;
      }

      if (item.table === "article_comments") {
        setComments((prev) => {
          const updated = prev.map((c) =>
            c.id === item.id ? { ...c, status: nextStatus } : c
          );
          const nextPending =
            updated.filter((c) => c.status === "pending").length +
            clubEntries.filter((e) => e.status === "pending").length;
          onCountsChange?.({ total: updated.length + clubEntries.length, pending: nextPending });
          return updated;
        });
      } else {
        setClubEntries((prev) => {
          const updated = prev.map((e) =>
            e.id === item.id ? { ...e, status: nextStatus } : e
          );
          const nextPending =
            comments.filter((c) => c.status === "pending").length +
            updated.filter((e) => e.status === "pending").length;
          onCountsChange?.({ total: comments.length + updated.length, pending: nextPending });
          return updated;
        });
      }

      onToast(
        "ok",
        nextStatus === "published"
          ? "Kayıt onaylandı ve yayına alındı."
          : "Kayıt gizlendi (kamuya kapalı)."
      );
    } catch {
      onToast("err", "Durum güncellenirken ağ hatası oluştu.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (item: UnifiedCommunityItem) => {
    const key = `${item.table}:${item.id}:delete`;
    setBusyKey(key);
    try {
      const res = await fetch(
        `/api/admin/community?table=${encodeURIComponent(item.table)}&id=${encodeURIComponent(
          item.id
        )}`,
        { method: "DELETE" }
      );
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onToast("err", json.error ?? "Kayıt silinemedi.");
        return;
      }

      if (item.table === "article_comments") {
        setComments((prev) => {
          const updated = prev.filter((c) => c.id !== item.id);
          const nextPending =
            updated.filter((c) => c.status === "pending").length +
            clubEntries.filter((e) => e.status === "pending").length;
          onCountsChange?.({ total: updated.length + clubEntries.length, pending: nextPending });
          return updated;
        });
      } else {
        setClubEntries((prev) => {
          const updated = prev.filter((e) => e.id !== item.id);
          const nextPending =
            comments.filter((c) => c.status === "pending").length +
            updated.filter((e) => e.status === "pending").length;
          onCountsChange?.({ total: comments.length + updated.length, pending: nextPending });
          return updated;
        });
      }
      setConfirmDeleteKey(null);
      onToast("ok", "Topluluk kaydı kalıcı olarak silindi.");
    } catch {
      onToast("err", "Silme sırasında ağ hatası oluştu.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section>
      {/* Üst Filtre & Moderasyon Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] px-6 py-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `Tümü (${unifiedItems.length})` },
              { id: "pending", label: `Onay Bekleyen (${pendingCount})` },
              { id: "comments", label: `Yorumlar (${comments.length})` },
              { id: "club", label: `Kulüp (${clubEntries.length})` },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-[2px] border px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  active
                    ? f.id === "pending"
                      ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                      : "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadCommunity()}
          className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          <span>Listeyi Yenile</span>
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 border-b border-[var(--grid-line)] bg-red-500/10 px-6 py-3.5 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && unifiedItems.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-20 font-mono text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
          <span>Topluluk yorumları ve Kulüp paylaşımları yükleniyor...</span>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <Users className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
          <p className="mt-3 font-display text-lg font-bold">
            Bu filtrede topluluk kaydı bulunmuyor
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            KVKK-uyumlu AI moderatör şüpheli gördüğü paylaşımları otomatik olarak{" "}
            <strong className="text-[var(--text-primary)]">Onay Bekleyen</strong> sekmesine düşürür.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--grid-line)]">
          {visibleItems.map((item) => {
            const itemKey = `${item.table}:${item.id}`;
            const isDeletingConfirm = confirmDeleteKey === itemKey;
            const isBusy = busyKey?.startsWith(`${itemKey}:`) ?? false;

            return (
              <article
                key={itemKey}
                className={`p-5 sm:p-6 transition-colors ${
                  item.status === "pending"
                    ? "bg-amber-500/[0.06]"
                    : item.status === "hidden"
                      ? "opacity-70 bg-[var(--bg-surface)]/40"
                      : "bg-[var(--bg-canvas)]"
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
                      <span
                        className={`inline-flex items-center gap-1 border px-2 py-0.5 font-bold ${
                          item.status === "pending"
                            ? "border-amber-600/45 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                            : item.status === "published"
                              ? "border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-muted)]"
                        }`}
                      >
                        {item.status === "pending" && <ShieldAlert className="h-3 w-3" />}
                        {item.status === "pending"
                          ? "BEKLİYOR"
                          : item.status === "published"
                            ? "YAYINDA"
                            : "GİZLİ"}
                      </span>

                      <span className="inline-flex items-center gap-1 border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-primary)]">
                        {item.table === "article_comments" ? (
                          <MessageSquare className="h-3 w-3 text-[var(--accent)]" />
                        ) : (
                          <Users className="h-3 w-3 text-[var(--accent)]" />
                        )}
                        {item.kindLabel}
                      </span>

                      <span className="font-semibold text-[var(--text-primary)]">
                        {item.authorName}
                      </span>
                      <span className="text-[var(--text-muted)]">({item.authorRole})</span>
                      <span className="text-[var(--text-muted)]">•</span>
                      <span className="text-[var(--text-muted)]">
                        {formatShortDate(item.createdAt)}
                      </span>
                    </div>

                    <p className="font-mono text-xs font-semibold text-[var(--accent)] truncate">
                      {item.titleOrSlug}
                    </p>

                    <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]">
                      {item.body}
                    </p>

                    {item.extraPrompt && (
                      <pre className="mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap border border-[var(--grid-line)] bg-[var(--bg-surface)] p-3 font-mono text-[11px] text-[var(--text-secondary)]">
                        {item.extraPrompt}
                      </pre>
                    )}
                  </div>

                  {/* Sağ Aksiyon Butonları: Onayla / Gizle / Sil */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {item.status !== "published" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUpdateStatus(item, "published")}
                        className="inline-flex items-center gap-1.5 rounded-[2px] bg-emerald-600 px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-white hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Onayla</span>
                      </button>
                    )}

                    {item.status !== "hidden" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUpdateStatus(item, "hidden")}
                        className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-amber-600 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Gizle</span>
                      </button>
                    )}

                    {isDeletingConfirm ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(item)}
                          className="rounded-[2px] bg-red-600 px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-white hover:bg-red-700 cursor-pointer disabled:opacity-60"
                        >
                          Evet, Sil
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="rounded-[2px] border border-[var(--grid-line)] px-2.5 py-1.5 font-mono text-[10.5px] uppercase text-[var(--text-muted)] cursor-pointer"
                        >
                          Vazgeç
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteKey(itemKey)}
                        className="inline-flex items-center gap-1 rounded-[2px] border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-300 hover:bg-red-600 hover:text-white transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Sil</span>
                      </button>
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
