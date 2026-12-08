"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Cpu,
  Eye,
  Flame,
  Layers,
  Loader2,
  Plus,
  Rocket,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  clubPrompts as fallbackPrompts,
  showcaseItems as fallbackShowcase,
} from "@/data/kulup";
import { ClubPrompt, ShowcaseItem } from "@/types/content";
import { CopyButton } from "@/components/CopyButton";
import { CorporateWorkshopCta } from "@/components/CorporateWorkshopCta";

const promptCategories: ("Tümü" | ClubPrompt["category"])[] = [
  "Tümü",
  "Günlük Hayat",
  "Yazılım",
  "Öğrenme",
  "İçerik",
  "İş & Analiz",
];

const LIKED_CLUB_STORAGE_KEY = "superzeka-club-liked-entries";

function isSampleTemplateRole(role?: string | null): boolean {
  if (!role) return false;
  return role.toLocaleLowerCase("tr-TR").includes("örnek şablon");
}

interface KulupHubProps {
  initialPrompts?: ClubPrompt[];
  initialShowcase?: ShowcaseItem[];
}

export function KulupHub({
  initialPrompts = fallbackPrompts,
  initialShowcase = fallbackShowcase,
}: KulupHubProps) {
  const [prompts, setPrompts] = useState<ClubPrompt[]>(initialPrompts);
  const [showcase, setShowcase] = useState<ShowcaseItem[]>(initialShowcase);
  const [selectedPromptCat, setSelectedPromptCat] = useState<"Tümü" | ClubPrompt["category"]>(
    "Tümü"
  );
  const [upvotedIds, setUpvotedIds] = useState<string[]>([]);
  const [selectedShowcase, setSelectedShowcase] = useState<ShowcaseItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [entryType, setEntryType] = useState<"prompt" | "showcase">("prompt");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [authorRole, setAuthorRole] = useState("");
  const [category, setCategory] = useState<ClubPrompt["category"]>("Günlük Hayat");
  const [description, setDescription] = useState("");
  const [promptBody, setPromptBody] = useState("");
  const [stackInput, setStackInput] = useState("Next.js, Tailwind");
  const [honeypot, setHoneypot] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LIKED_CLUB_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setUpvotedIds(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const filteredPrompts =
    selectedPromptCat === "Tümü"
      ? prompts
      : prompts.filter((p) => p.category === selectedPromptCat);

  const handleUpvote = async (id: string, kind: "showcase" | "prompt") => {
    if (upvotedIds.includes(id)) return;

    const nextLiked = [...upvotedIds, id];
    setUpvotedIds(nextLiked);

    if (kind === "showcase") {
      setShowcase((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, upvotes: item.upvotes + 1 } : item
        )
      );
    } else {
      setPrompts((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, saves: item.saves + 1 } : item
        )
      );
    }

    try {
      window.localStorage.setItem(LIKED_CLUB_STORAGE_KEY, JSON.stringify(nextLiked));
    } catch {
      // ignore storage errors
    }

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return;
    }

    try {
      const res = await fetch("/api/club", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "like", id }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { likesCount?: number };
      if (typeof data.likesCount === "number") {
        if (kind === "showcase") {
          setShowcase((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, upvotes: data.likesCount! } : item
            )
          );
        } else {
          setPrompts((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, saves: data.likesCount! } : item
            )
          );
        }
      }
    } catch {
      // optimistic UI korunur
    }
  };

  const resetForm = () => {
    setTitle("");
    setAuthor("");
    setAuthorRole("");
    setDescription("");
    setPromptBody("");
    setStackInput("Next.js, Tailwind");
    setHoneypot("");
    setFormError(null);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;

    setSubmitting(true);
    setFormError(null);

    try {
      const res = await fetch("/api/club", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entry_type: entryType,
          title: title.trim(),
          summary:
            description.trim() ||
            (entryType === "prompt"
              ? "Kulüp üyesi tarafından paylaşılan çalışan Türkçe istem."
              : "SüperZeka Atölye prensipleriyle kısa sürede inşa edilen yeni mini proje."),
          prompt_text: entryType === "prompt" ? promptBody.trim() : undefined,
          tool_used:
            entryType === "showcase"
              ? stackInput.trim() || "Next.js, AI API"
              : "Claude / Gemini / ChatGPT",
          category: entryType === "prompt" ? category : "Topluluk Vitrini",
          author_name: author.trim(),
          author_role: authorRole.trim() || "Topluluk Üyesi",
          website: honeypot,
        }),
      });

      const data = (await res.json()) as {
        status?: string;
        message?: string;
        prompt?: ClubPrompt;
        showcase?: ShowcaseItem;
      };

      if (!res.ok || data.status === "error") {
        setFormError(
          data.message ?? "Paylaşım kaydedilemedi. Lütfen alanları kontrol edip tekrar dene."
        );
        return;
      }

      if (data.status === "pending") {
        setToastMessage(
          data.message ??
            "Paylaşımın alındı ve topluluk moderasyon incelemesine iletildi. Onaylandığında yayınlanacaktır."
        );
      } else if (entryType === "prompt" && data.prompt) {
        setPrompts((prev) => [data.prompt!, ...prev]);
        setToastMessage(
          data.message ?? "Promptun canlı Kulüp kütüphanesinde yayınlandı."
        );
      } else if (entryType === "showcase" && data.showcase) {
        setShowcase((prev) => [data.showcase!, ...prev]);
        setToastMessage(
          data.message ?? "Projen 'Bugün AI ile Ne Ürettim?' vitrinine eklendi."
        );
      }

      resetForm();
      setModalOpen(false);
      window.setTimeout(() => setToastMessage(null), 4500);
    } catch {
      setFormError("Bağlantı hatası oluştu. Lütfen tekrar dene.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Üst Başlık */}
      <header className="flex flex-col gap-5 border-b border-[var(--grid-line)] p-6 sm:p-10 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Users className="h-3.5 w-3.5" />
            <span>04 / KULÜP — TÜRK AI KANTİNİ &amp; PROMPT ARŞİVİ</span>
          </div>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-[-0.04em] leading-[1.04] sm:text-5xl">
            Birlikte Üret, Çalışan Promptu Paylaş.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            Bugün yapay zekayla çıkardığın mini ürünü sergile veya test edilmiş Türkçe promptunu
            canlı olarak topluluğa bırak.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setModalOpen(true);
          }}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Yeni Proje / Prompt Ekle</span>
        </button>
      </header>

      {toastMessage && (
        <div className="flex items-center gap-2.5 border-b border-[var(--grid-line)] bg-emerald-500/10 px-6 py-3.5 text-sm font-medium text-emerald-700 dark:text-emerald-300 animate-content-fade">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* BÖLÜM 1: BUGÜN AI İLE NE ÜRETTİM? */}
      <section className="border-b border-[var(--grid-line)]">
        <div className="flex items-center justify-between border-b border-[var(--grid-line)] px-6 py-4 sm:px-8">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Rocket className="h-4 w-4" />
            <span>Bugün AI ile Ne Ürettim? Vitrini</span>
          </div>
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            {showcase.length} PROJE
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {showcase.map((item, idx) => {
            const upvoted = upvotedIds.includes(item.id);
            const isSampleTemplate = isSampleTemplateRole(item.makerTag);
            return (
              <article
                key={item.id}
                onClick={() => setSelectedShowcase(item)}
                className={`arch-cell group flex flex-col justify-between border-b border-[var(--grid-line)] p-6 sm:p-8 cursor-pointer transition-colors hover:bg-[var(--bg-surface)]/70 ${
                  idx % 2 === 1 ? "md:border-l border-[var(--grid-line)]" : ""
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                        <span className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 font-semibold text-[var(--text-primary)]">
                          {item.demoLabel}
                        </span>
                        {isSampleTemplate && (
                          <span className="border border-amber-600/35 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                            ÖRNEK ŞABLON
                          </span>
                        )}
                        <span>•</span>
                        <span>{item.createdAt}</span>
                      </div>
                      <h3 className="mt-3 font-display text-xl font-bold tracking-tight text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                        {item.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      disabled={upvoted}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleUpvote(item.id, "showcase");
                      }}
                      className={`flex shrink-0 flex-col items-center border px-3 py-1.5 font-mono text-xs font-bold transition-colors cursor-pointer disabled:cursor-default active:scale-95 ${
                        upvoted
                          ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                          : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      }`}
                      aria-label="Projeyi destekle"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      <span>{item.upvotes}</span>
                    </button>
                  </div>

                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                    {item.summary}
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--grid-line)] pt-4">
                  <div className="flex flex-wrap gap-1.5">
                    {item.stack.map((tech) => (
                      <span
                        key={tech}
                        className="border border-[var(--grid-line)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[10.5px]">
                    <span className="text-[var(--text-muted)]">
                      {isSampleTemplate
                        ? "SüperZeka.club"
                        : `${item.makerName} • ${item.makerTag}`}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[var(--accent)] group-hover:underline">
                      <span>Detay</span>
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* BÖLÜM 2: PROMPT ARŞİVİ */}
      <section>
        <div className="flex flex-col border-b border-[var(--grid-line)] lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2 px-6 py-4 sm:px-8 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Flame className="h-4 w-4" />
            <span>Çalışan Türkçe Prompt Kütüphanesi ({filteredPrompts.length})</span>
          </div>

          <div className="flex flex-wrap divide-x divide-[var(--grid-line)] border-t border-[var(--grid-line)] lg:border-l lg:border-t-0">
            {promptCategories.map((cat) => {
              const active = selectedPromptCat === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedPromptCat(cat)}
                  className={`px-4 py-3 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2">
          {filteredPrompts.map((prompt, idx) => {
            const upvoted = upvotedIds.includes(prompt.id);
            const isSampleTemplate = isSampleTemplateRole(prompt.authorRole);
            return (
              <article
                key={prompt.id}
                className={`arch-cell flex flex-col justify-between border-b border-[var(--grid-line)] p-6 sm:p-8 ${
                  idx % 2 === 1 ? "lg:border-l border-[var(--grid-line)]" : ""
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                          {prompt.category}
                        </span>
                        {isSampleTemplate && (
                          <span className="border border-amber-600/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                            ÖRNEK ŞABLON
                          </span>
                        )}
                        {prompt.isPromptOfTheDay && !isSampleTemplate && (
                          <span className="inline-flex items-center gap-1 border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--text-primary)]">
                            <Sparkles className="h-2.5 w-2.5 text-[var(--accent)]" />
                            Günün Seçimi
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
                        {prompt.title}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={upvoted}
                        onClick={() => void handleUpvote(prompt.id, "prompt")}
                        className={`inline-flex items-center gap-1 border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-default ${
                          upvoted
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                        }`}
                        aria-label="Promptu beğen"
                      >
                        <ArrowUp className="h-3 w-3" />
                        <span>{prompt.saves}</span>
                      </button>
                      <CopyButton
                        text={prompt.promptText}
                        label="Kopyala"
                        copiedLabel="Kopyalandı ✓"
                        variant="solid"
                      />
                    </div>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {prompt.description}
                  </p>

                  <div className="mt-4 border border-white/12 bg-[#09090C] p-4 text-zinc-100">
                    <pre className="whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed">
                      {prompt.promptText}
                    </pre>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--grid-line)] pt-3.5 font-mono text-[10.5px] text-[var(--text-muted)]">
                  <span>
                    {isSampleTemplate
                      ? "SüperZeka.club • Referans Şablon"
                      : `${prompt.author} • ${prompt.authorRole}`}
                  </span>
                  <span>{prompt.recommendedModel}</span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Kurumsal AI Atölyesi & Danışmanlık B2B Kancası */}
      <CorporateWorkshopCta />

      {/* VİTRİN PROJE DETAY MODALI */}
      {selectedShowcase && (() => {
        const isSelectedSample = isSampleTemplateRole(selectedShowcase.makerTag);
        const isSelectedUpvoted = upvotedIds.includes(selectedShowcase.id);
        const blueprintPrompt = `Proje Fikri: ${selectedShowcase.title}\nAmaç: ${selectedShowcase.summary}\nKullanılacak Araçlar: ${selectedShowcase.stack.join(", ")}\n\nBana bu mini projeyi 1 günde sıfırdan ayağa kaldırmam için dosya yapısını, temel veri akışını ve ilk çalışan prototip kodunu adım adım Türkçe olarak çıkar.`;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4 overflow-y-auto"
            onClick={() => setSelectedShowcase(null)}
          >
            <div
              className="relative my-8 w-full max-w-2xl border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-2xl animate-content-fade"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setSelectedShowcase(null)}
                className="absolute right-4 top-4 p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Kapat"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2 py-0.5 font-semibold text-[var(--text-primary)]">
                  {selectedShowcase.demoLabel}
                </span>
                {isSelectedSample && (
                  <span className="border border-amber-600/35 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                    ÖRNEK ŞABLON
                  </span>
                )}
                <span>•</span>
                <span>{selectedShowcase.buildTime}</span>
              </div>

              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                {selectedShowcase.title}
              </h2>
              <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                {isSelectedSample
                  ? "SüperZeka.club • Örnek Üretim Kurgusu"
                  : `${selectedShowcase.makerName} • ${selectedShowcase.makerTag}`}
              </p>

              {/* 1. Nasıl Çalışır? */}
              <div className="mt-6 border border-[var(--grid-line)] bg-[var(--bg-canvas)] p-4 sm:p-5">
                <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                  <Layers className="h-3.5 w-3.5" />
                  <span>Nasıl Çalışır?</span>
                </div>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                  {selectedShowcase.summary}
                </p>
              </div>

              {/* 2. Kullanılan Araçlar */}
              <div className="mt-4 border border-[var(--grid-line)] bg-[var(--bg-canvas)] p-4 sm:p-5">
                <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                  <Cpu className="h-3.5 w-3.5" />
                  <span>Kullanılan Araçlar &amp; Akış Yığını</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {selectedShowcase.stack.map((tech) => (
                    <span
                      key={tech}
                      className="border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--text-primary)]"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>

              {/* 3. Örnek Başlangıç Promptu / Akış Özeti */}
              <div className="mt-4 border border-white/12 bg-[#09090C] p-4 sm:p-5 text-zinc-100">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                    Bunu Kendin Kur — Başlangıç Promptu
                  </span>
                  <CopyButton
                    text={blueprintPrompt}
                    label="Promptu Kopyala"
                    copiedLabel="Kopyalandı ✓"
                    variant="solid"
                    size="sm"
                  />
                </div>
                <pre className="mt-3 whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed text-zinc-200">
                  {blueprintPrompt}
                </pre>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--grid-line)] pt-4">
                <button
                  type="button"
                  disabled={isSelectedUpvoted}
                  onClick={() => void handleUpvote(selectedShowcase.id, "showcase")}
                  className={`inline-flex items-center gap-2 rounded-[2px] border px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:cursor-default ${
                    isSelectedUpvoted
                      ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                      : "border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  }`}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  <span>
                    {isSelectedUpvoted
                      ? `Desteklendi (${selectedShowcase.upvotes})`
                      : `Projeyi Destekle (${selectedShowcase.upvotes})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedShowcase(null)}
                  className="rounded-[2px] bg-[var(--text-primary)] px-5 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
                >
                  Kapat
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* YENİ PROJE / PROMPT EKLEME MODALI (CANLI SUPABASE KAYDI) */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="relative my-8 w-full max-w-3xl border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-2xl animate-content-fade"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="absolute right-4 top-4 p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Kapat"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              Canlı Topluluk Paylaşımı
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">
              Yeni Proje veya Türkçe Prompt Ekle
            </h2>

            <div className="mt-4 inline-grid grid-cols-2 border border-[var(--grid-line)] bg-[var(--bg-canvas)] p-1">
              <button
                type="button"
                onClick={() => {
                  setEntryType("prompt");
                  setFormError(null);
                }}
                className={`px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  entryType === "prompt"
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                Prompt Paylaş
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryType("showcase");
                  setFormError(null);
                }}
                className={`px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  entryType === "showcase"
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                Ürettiğim Proje
              </button>
            </div>

            {formError && (
              <div className="mt-4 flex items-start gap-2 border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form
              onSubmit={handlePublish}
              className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12"
            >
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

              <div className="space-y-3.5 md:col-span-7">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Başlık
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    maxLength={140}
                    disabled={submitting}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      entryType === "prompt"
                        ? "Örn: Toplantı Kaydını 5 Aksiyon Maddesine Çevir"
                        : "Örn: Yurt Oda Gider Bölüştürücü"
                    }
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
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
                      placeholder="Örn: Ali Demir"
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Rol / Şehir
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      disabled={submitting}
                      value={authorRole}
                      onChange={(e) => setAuthorRole(e.target.value)}
                      placeholder="Örn: Geliştirici • Ankara"
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                {entryType === "prompt" ? (
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Kategori
                    </label>
                    <select
                      disabled={submitting}
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as ClubPrompt["category"])
                      }
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                    >
                      {promptCategories
                        .filter((c) => c !== "Tümü")
                        .map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Kullanılan Araçlar
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      disabled={submitting}
                      value={stackInput}
                      onChange={(e) => setStackInput(e.target.value)}
                      placeholder="Next.js, Gemini API"
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    {entryType === "prompt" ? "Kısa Açıklama" : "Ne Problemi Çözüyor?"}
                  </label>
                  <textarea
                    rows={2}
                    required
                    minLength={10}
                    maxLength={1200}
                    disabled={submitting}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="İnsanların bunu neden denemesi gerektiğini 1-2 cümlede özetle..."
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                  />
                </div>

                {entryType === "prompt" && (
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Prompt Metni
                    </label>
                    <textarea
                      rows={4}
                      required
                      minLength={10}
                      maxLength={3000}
                      disabled={submitting}
                      value={promptBody}
                      onChange={(e) => setPromptBody(e.target.value)}
                      placeholder="Kopyalanacak tam istemi yaz. Değişkenler için [KÖŞELİ PARANTEZ] kullan..."
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-65"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Yayınlanıyor...</span>
                    </>
                  ) : (
                    <span>Kulüpte Canlı Yayınla</span>
                  )}
                </button>
              </div>

              {/* Sağ: Canlı Önizleme */}
              <div className="md:col-span-5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)] mb-2">
                  <Eye className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>Canlı Kart Önizlemesi</span>
                </div>

                <div className="border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] p-4">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    {entryType === "prompt" ? category : "Topluluk Vitrini"}
                  </span>

                  <h3 className="mt-2 font-display text-base font-bold leading-snug text-[var(--text-primary)]">
                    {title.trim() ||
                      (entryType === "prompt"
                        ? "Prompt başlığın burada görünecek"
                        : "Proje başlığın burada görünecek")}
                  </h3>

                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {description.trim() || "Kısa açıklaman burada yer alır."}
                  </p>

                  {entryType === "prompt" ? (
                    <div className="mt-3 border border-white/10 bg-[#09090C] p-3 font-mono text-[10.5px] leading-relaxed text-zinc-200">
                      {promptBody.trim() || "Kopyalanabilir istem önizlemesi..."}
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {stackInput
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .map((tag) => (
                          <span
                            key={tag}
                            className="border border-[var(--grid-line)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                          >
                            {tag}
                          </span>
                        ))}
                    </div>
                  )}

                  <div className="mt-4 border-t border-[var(--grid-line)] pt-2.5 font-mono text-[10px] text-[var(--text-muted)]">
                    {author.trim() || "Kulüp Üyesi"} • Az önce
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
