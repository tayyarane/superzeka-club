"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Pin,
  Send,
  Sparkles,
} from "lucide-react";
import { AgentSpark, DiscussionComment } from "@/types/content";
import { stripSurroundingQuotes } from "@/lib/editorial-desks";

interface AgentSparkDiscussionProps {
  contentId: string;
  articleSlug?: string;
  spark: AgentSpark;
}

export function AgentSparkDiscussion({
  contentId,
  articleSlug,
  spark,
}: AgentSparkDiscussionProps) {
  const slugKey = (articleSlug ?? contentId).trim();
  const likedStorageKey = `superzeka-liked-comments-${slugKey}`;

  const [comments, setComments] = useState<DiscussionComment[]>(spark.initialComments);
  const [loadingList, setLoadingList] = useState(true);
  const [author, setAuthor] = useState("");
  const [role, setRole] = useState("");
  const [content, setContent] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<
    { kind: "success" | "error"; message: string } | null
  >(null);
  const [upvotedIds, setUpvotedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const savedLikes = window.localStorage.getItem(likedStorageKey);
      if (savedLikes) {
        const parsed = JSON.parse(savedLikes);
        if (Array.isArray(parsed)) setUpvotedIds(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, [likedStorageKey]);

  useEffect(() => {
    let active = true;
    setLoadingList(true);

    async function loadLiveComments() {
      try {
        const res = await fetch(
          `/api/comments?slug=${encodeURIComponent(slugKey)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          status?: string;
          comments?: DiscussionComment[];
        };
        if (!active) return;

        const liveComments = Array.isArray(data.comments) ? data.comments : [];
        if (liveComments.length > 0) {
          setComments(liveComments);
        } else if (data.status === "success") {
          setComments(spark.initialComments);
        }
      } catch {
        // ağ hatasında initialComments korunur
      } finally {
        if (active) setLoadingList(false);
      }
    }

    void loadLiveComments();
    return () => {
      active = false;
    };
  }, [slugKey, spark.initialComments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedBody = content.trim();
    if (!trimmedBody || submitting) return;

    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: slugKey,
          authorName: author.trim(),
          authorRole: role.trim(),
          body: trimmedBody,
          website: honeypot,
        }),
      });

      const data = (await res.json()) as {
        status?: string;
        message?: string;
        comment?: DiscussionComment;
      };

      if (!res.ok || data.status === "error") {
        setFeedback({
          kind: "error",
          message:
            data.message ?? "Yorum kaydedilemedi. Lütfen alanları kontrol edip tekrar dene.",
        });
        return;
      }

      if (data.comment && data.comment.content) {
        setComments((prev) => [data.comment!, ...prev]);
      }
      setContent("");
      setFeedback({
        kind: "success",
        message: data.message ?? "Yorumun canlı tartışma akışına eklendi.",
      });
    } catch {
      setFeedback({
        kind: "error",
        message: "Bağlantı hatası oluştu. Lütfen tekrar dene.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async (id: string) => {
    if (upvotedIds.includes(id)) return;

    const nextLiked = [...upvotedIds, id];
    setUpvotedIds(nextLiked);
    setComments((prev) =>
      prev.map((c) => (c.id === id ? { ...c, upvotes: c.upvotes + 1 } : c))
    );

    try {
      window.localStorage.setItem(likedStorageKey, JSON.stringify(nextLiked));
    } catch {
      // ignore storage errors
    }

    // Yalnızca gerçek UUID yorumlar için canlı beğeni API'sini çağır
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return;
    }

    try {
      const res = await fetch("/api/comments/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { likesCount?: number };
      if (typeof data.likesCount === "number") {
        setComments((prev) =>
          prev.map((c) => (c.id === id ? { ...c, upvotes: data.likesCount! } : c))
        );
      }
    } catch {
      // optimistic UI korunur
    }
  };

  const cleanQuestion = stripSurroundingQuotes(spark.question || "");

  return (
    <section id="ajan-kivilcimi" className="border-t border-[var(--grid-line)]">
      {/* Sabitlenmiş SüperZeka Ajanı Kıvılcımı (Yalnızca gerçek soru varsa) */}
      {cleanQuestion && (
        <div className="border-b border-[var(--grid-line)] bg-[var(--bg-surface)] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              <Pin className="h-3.5 w-3.5" />
              <span>{spark.contextHint}</span>
            </div>
            <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              {spark.promptTag}
            </span>
          </div>

          <div className="mt-4 border-l-2 border-[var(--accent)] pl-4 sm:pl-5">
            <p className="font-display text-lg font-bold tracking-[-0.02em] leading-snug text-[var(--text-primary)] sm:text-xl">
              &ldquo;{cleanQuestion}&rdquo;
            </p>
          </div>
        </div>
      )}

      {/* Canlı Yorum Ekleme Formu + Yorum Akışı */}
      <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Sol 5 Sütun: Canlı Yorum Yazıcı */}
        <form
          onSubmit={handleSubmit}
          className="p-6 sm:p-8 space-y-4 lg:col-span-5 bg-[var(--bg-canvas)]"
        >
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Tartışmaya Katıl</span>
          </div>

          {/* Botlara karşı gizli honeypot alanı */}
          <input
            type="text"
            name="website"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Adın / Takma Ad
              </label>
              <input
                type="text"
                maxLength={60}
                disabled={submitting}
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Örn: Deniz K."
                className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Rol / Alan
              </label>
              <input
                type="text"
                maxLength={60}
                disabled={submitting}
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Örn: Öğrenci, Geliştirici"
                className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
              Görüşün
            </label>
            <textarea
              rows={4}
              required
              minLength={3}
              maxLength={1500}
              disabled={submitting}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="Ajanın sorusuna cevabını, kendi deneyimini veya itirazını yaz..."
              className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
            />
          </div>

          {feedback && (
            <div
              className={`flex items-start gap-2 border px-3 py-2 text-xs ${
                feedback.kind === "success"
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
              }`}
            >
              {feedback.kind === "success" ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-65"
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Yayınlanıyor...</span>
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                <span>Yorumu Yayınla</span>
              </>
            )}
          </button>
        </form>

        {/* Sağ 7 Sütun: Canlı Yorum Akışı */}
        <div className="lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[var(--grid-line)] px-6 py-3.5 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-[var(--accent)]" />
              Kulüp Yorumları ({comments.length})
            </span>
            <span>{loadingList ? "YÜKLENİYOR..." : "CANLI AKIŞ"}</span>
          </div>

          {!loadingList && comments.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
              Bu dosya için ilk yorumu sen bırak; fikrin tüm okurlarla canlı paylaşılır.
            </div>
          ) : (
            <div className="divide-y divide-[var(--grid-line)]">
              <AnimatePresence initial={false}>
                {comments.map((comment) => {
                  const upvoted = upvotedIds.includes(comment.id);
                  return (
                    <motion.div
                      key={comment.id}
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22 }}
                      className="flex items-start justify-between gap-4 p-6"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {comment.author}
                          </span>
                          <span className="text-[var(--text-muted)]">•</span>
                          <span className="text-[var(--text-muted)]">{comment.role}</span>
                          <span className="text-[var(--text-muted)]">•</span>
                          <span className="text-[var(--text-muted)]">{comment.timestamp}</span>
                        </div>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                          {comment.content}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleUpvote(comment.id)}
                        disabled={upvoted}
                        className={`flex shrink-0 flex-col items-center border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-default ${
                          upvoted
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
                        }`}
                        aria-label="Yorumu destekle"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                        <span>{comment.upvotes}</span>
                      </button>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
