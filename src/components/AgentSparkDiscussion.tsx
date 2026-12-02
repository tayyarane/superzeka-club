"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, MessageSquare, Pin, Send, Sparkles } from "lucide-react";
import { AgentSpark, DiscussionComment } from "@/types/content";
import { stripSurroundingQuotes } from "@/lib/editorial-desks";

interface AgentSparkDiscussionProps {
  contentId: string;
  spark: AgentSpark;
}

export function AgentSparkDiscussion({
  contentId,
  spark,
}: AgentSparkDiscussionProps) {
  const storageKey = `superzeka-comments-${contentId}`;
  const [comments, setComments] = useState<DiscussionComment[]>(spark.initialComments);
  const [author, setAuthor] = useState("");
  const [role, setRole] = useState("");
  const [content, setContent] = useState("");
  const [upvotedIds, setUpvotedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setComments(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    const newComment: DiscussionComment = {
      id: `user-${Date.now()}`,
      author: author.trim() || "Kulüp Okuru",
      role: role.trim() || "SüperZeka Üyesi",
      content: content.trim(),
      timestamp: "Az önce",
      upvotes: 1,
    };

    const next = [newComment, ...comments];
    setComments(next);
    setContent("");
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const toggleUpvote = (id: string) => {
    const already = upvotedIds.includes(id);
    setUpvotedIds((prev) =>
      already ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setComments((prev) => {
      const updated = prev.map((c) =>
        c.id === id ? { ...c, upvotes: c.upvotes + (already ? -1 : 1) } : c
      );
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }
      return updated;
    });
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Adın / Takma Ad
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Örn: Deniz K."
                className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Rol / Alan
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Örn: Öğrenci, Geliştirici"
                className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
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
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Ajanın sorusuna cevabını, kendi deneyimini veya itirazını yaz..."
              className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Yorumu Yayınla</span>
          </button>
        </form>

        {/* Sağ 7 Sütun: Canlı Yorum Akışı */}
        <div className="lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[var(--grid-line)] px-6 py-3.5 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-[var(--accent)]" />
              Kulüp Yorumları ({comments.length})
            </span>
            <span>CANLI AKIŞ</span>
          </div>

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
                      <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {comment.content}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleUpvote(comment.id)}
                      className={`flex shrink-0 flex-col items-center border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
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
        </div>
      </div>
    </section>
  );
}
