"use client";

import { useState } from "react";
import {
  ArrowUp,
  CheckCircle2,
  Eye,
  Flame,
  Plus,
  Rocket,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { clubPrompts as initialPrompts, showcaseItems as initialShowcase } from "@/data/kulup";
import { ClubPrompt, ShowcaseItem } from "@/types/content";
import { CopyButton } from "@/components/CopyButton";

const promptCategories: ("Tümü" | ClubPrompt["category"])[] = [
  "Tümü",
  "Günlük Hayat",
  "Yazılım",
  "Öğrenme",
  "İçerik",
  "İş & Analiz",
];

export function KulupHub() {
  const [prompts, setPrompts] = useState<ClubPrompt[]>(initialPrompts);
  const [showcase, setShowcase] = useState<ShowcaseItem[]>(initialShowcase);
  const [selectedPromptCat, setSelectedPromptCat] = useState<"Tümü" | ClubPrompt["category"]>(
    "Tümü"
  );
  const [upvotedIds, setUpvotedIds] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [entryType, setEntryType] = useState<"prompt" | "showcase">("prompt");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [category, setCategory] = useState<ClubPrompt["category"]>("Günlük Hayat");
  const [description, setDescription] = useState("");
  const [promptBody, setPromptBody] = useState("");
  const [stackInput, setStackInput] = useState("Next.js, Tailwind");

  const filteredPrompts =
    selectedPromptCat === "Tümü"
      ? prompts
      : prompts.filter((p) => p.category === selectedPromptCat);

  const handleUpvote = (id: string) => {
    const alreadyUpvoted = upvotedIds.includes(id);
    setUpvotedIds((prev) =>
      alreadyUpvoted ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setShowcase((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, upvotes: item.upvotes + (alreadyUpvoted ? -1 : 1) }
          : item
      )
    );
  };

  const resetForm = () => {
    setTitle("");
    setAuthor("");
    setDescription("");
    setPromptBody("");
    setStackInput("Next.js, Tailwind");
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (entryType === "prompt") {
      const newPrompt: ClubPrompt = {
        id: `prompt-user-${Date.now()}`,
        title: title.trim(),
        category,
        author: author.trim() || "Kulüp Üyesi",
        authorRole: "Yeni Katkı • Önizleme",
        description:
          description.trim() || "Kulüp üyesi tarafından paylaşılan çalışan Türkçe istem.",
        promptText:
          promptBody.trim() ||
          "Bana bu konuyu sade, adım adım ve günlük hayattan örnekle anlat.",
        recommendedModel: "Claude / Gemini / ChatGPT",
        saves: 1,
        createdAt: "Az önce",
      };
      setPrompts((prev) => [newPrompt, ...prev]);
      setToastMessage("Promptun Kulüp arşivine eklendi (Canlı önizleme).");
    } else {
      const newItem: ShowcaseItem = {
        id: `show-user-${Date.now()}`,
        title: title.trim(),
        makerName: author.trim() || "Kulüp Üreticisi",
        makerTag: "Topluluk Üyesi",
        summary:
          description.trim() ||
          "SüperZeka Atölye prensipleriyle kısa sürede inşa edilen yeni mini proje.",
        stack: stackInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        buildTime: "1 gün",
        upvotes: 1,
        demoLabel: "Yeni Vitrin",
        createdAt: "Az önce",
      };
      setShowcase((prev) => [newItem, ...prev]);
      setToastMessage("Projen 'Bugün AI ile Ne Ürettim?' vitrinine eklendi.");
    }

    resetForm();
    setModalOpen(false);
    window.setTimeout(() => setToastMessage(null), 3500);
  };

  return (
    <div className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Üst Başlık */}
      <header className="flex flex-col gap-5 border-b border-[var(--grid-line)] p-6 sm:p-10 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Users className="h-3.5 w-3.5" />
            <span>04 / KULÜP — ÜRETİM VİTRİNİ & PROMPT ARŞİVİ</span>
          </div>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-[-0.04em] leading-[1.04] sm:text-5xl">
            Birlikte Üret, Çalışan Promptu Paylaş.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            Bugün yapay zekayla çıkardığın mini ürünü sergile veya test edilmiş Türkçe promptunu
            tek tıkla topluluğa bırak.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Yeni Konu / Prompt Ekle</span>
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
            return (
              <article
                key={item.id}
                className={`arch-cell flex flex-col justify-between border-b border-[var(--grid-line)] p-6 sm:p-8 ${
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
                        <span>•</span>
                        <span>{item.buildTime}</span>
                        <span>•</span>
                        <span>{item.createdAt}</span>
                      </div>
                      <h3 className="mt-3 font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
                        {item.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUpvote(item.id)}
                      className={`flex shrink-0 flex-col items-center border px-3 py-1.5 font-mono text-xs font-bold transition-colors cursor-pointer active:scale-95 ${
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

                  <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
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
                  <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                    {item.makerName} • {item.makerTag}
                  </span>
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
            <span>Çalışan Türkçe Prompt Kütüphanesi</span>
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
          {filteredPrompts.map((prompt, idx) => (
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
                      {prompt.isPromptOfTheDay && (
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

                  <CopyButton
                    text={prompt.promptText}
                    label="Kopyala"
                    copiedLabel="Kopyalandı ✓"
                    variant="solid"
                  />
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
                  {prompt.author} • {prompt.authorRole}
                </span>
                <span>{prompt.recommendedModel}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* YENİ KONU / PROMPT EKLEME ÖNİZLEME MODALI */}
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
              Canlı Önizlemeli Paylaşım
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">
              Yeni Konu veya Prompt Ekle
            </h2>

            <div className="mt-4 inline-grid grid-cols-2 border border-[var(--grid-line)] bg-[var(--bg-canvas)] p-1">
              <button
                type="button"
                onClick={() => setEntryType("prompt")}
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
                onClick={() => setEntryType("showcase")}
                className={`px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  entryType === "showcase"
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                Ürettiğim Proje
              </button>
            </div>

            <form
              onSubmit={handlePublish}
              className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12"
            >
              <div className="space-y-3.5 md:col-span-7">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Başlık
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      entryType === "prompt"
                        ? "Örn: Toplantı Kaydını 5 Aksiyon Maddesine Çevir"
                        : "Örn: Yurt Oda Gider Bölüştürücü"
                    }
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Adın / Takma Ad
                    </label>
                    <input
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      placeholder="Örn: Ali Demir"
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  {entryType === "prompt" ? (
                    <div>
                      <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                        Kategori
                      </label>
                      <select
                        value={category}
                        onChange={(e) =>
                          setCategory(e.target.value as ClubPrompt["category"])
                        }
                        className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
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
                        value={stackInput}
                        onChange={(e) => setStackInput(e.target.value)}
                        placeholder="Next.js, Gemini API"
                        className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    {entryType === "prompt" ? "Kısa Açıklama" : "Ne Problemi Çözüyor?"}
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="İnsanların bunu neden denemesi gerektiğini 1-2 cümlede özetle..."
                    className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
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
                      value={promptBody}
                      onChange={(e) => setPromptBody(e.target.value)}
                      placeholder="Kopyalanacak tam istemi yaz. Değişkenler için [KÖŞELİ PARANTEZ] kullan..."
                      className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs leading-relaxed focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full rounded-[2px] bg-[var(--text-primary)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
                >
                  Önizlemeyi Kulüpte Yayınla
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
                    {entryType === "prompt" ? category : "Yeni Vitrin"}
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
