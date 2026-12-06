"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Rss,
  Trash2,
  X,
} from "lucide-react";

export interface SourceItem {
  id: string;
  name: string;
  url: string;
  desk: string;
  source_type: string;
  is_active: boolean;
  created_at: string | null;
}

interface AdminSourcesTabProps {
  onToast: (kind: "ok" | "err", text: string) => void;
  onCountChange?: (count: number) => void;
}

const DESKS = [
  "Modeller & Kod",
  "Medya & Üretim",
  "Bilim, Sağlık & Eğitim",
  "Ekonomi, Ekosistem & Dizin",
  "Donanım, Robotik & Fiziksel AI",
  "Politika, Güvenlik, Telif & Toplum",
] as const;

const SOURCE_TYPES = [
  { id: "rss", label: "RSS Akışı" },
  { id: "blog", label: "Resmi Blog" },
  { id: "arxiv", label: "ArXiv / Araştırma" },
  { id: "github", label: "GitHub / Release" },
] as const;

export function AdminSourcesTab({ onToast, onCountChange }: AdminSourcesTabProps) {
  const [sources, setSources] = useState<SourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDesk, setSelectedDesk] = useState<"Tümü" | string>("Tümü");

  // Form state
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("https://");
  const [desk, setDesk] = useState<string>(DESKS[0]);
  const [sourceType, setSourceType] = useState<string>("rss");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadSources = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/sources", { cache: "no-store" });
      const json = (await res.json()) as { sources?: SourceItem[]; error?: string };
      if (!res.ok) {
        setError(json.error ?? "Kaynaklar yüklenemedi.");
        return;
      }
      const list = json.sources ?? [];
      setSources(list);
      onCountChange?.(list.length);
    } catch {
      setError("Kaynaklar alınırken ağ hatası oluştu.");
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !url.trim() || saving) return;
    setSaving(true);

    try {
      const res = await fetch("/api/admin/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          url: url.trim(),
          desk,
          source_type: sourceType,
          is_active: true,
        }),
      });
      const json = (await res.json()) as { source?: SourceItem; error?: string };
      if (!res.ok || !json.source) {
        onToast("err", json.error ?? "Kaynak eklenemedi.");
        return;
      }

      const nextList = [json.source, ...sources];
      setSources(nextList);
      onCountChange?.(nextList.length);
      setName("");
      setUrl("https://");
      setFormOpen(false);
      onToast("ok", `"${json.source.name}" kaynağı eklendi.`);
    } catch {
      onToast("err", "Kaynak eklenirken bağlantı hatası oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: SourceItem) => {
    const nextActive = !item.is_active;
    setBusyId(item.id);
    try {
      const res = await fetch("/api/admin/sources", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, is_active: nextActive }),
      });
      if (!res.ok) {
        onToast("err", "Kaynak durumu güncellenemedi.");
        return;
      }
      setSources((prev) =>
        prev.map((s) => (s.id === item.id ? { ...s, is_active: nextActive } : s))
      );
      onToast("ok", `"${item.name}" ${nextActive ? "aktif" : "pasif"} yapıldı.`);
    } catch {
      onToast("err", "Durum değiştirilirken ağ hatası oluştu.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/sources?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        onToast("err", "Kaynak silinemedi.");
        return;
      }
      const next = sources.filter((s) => s.id !== id);
      setSources(next);
      onCountChange?.(next.length);
      setConfirmDeleteId(null);
      onToast("ok", "Kaynak silindi.");
    } catch {
      onToast("err", "Silme sırasında ağ hatası oluştu.");
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    if (selectedDesk === "Tümü") return sources;
    return sources.filter(
      (s) => s.desk.toLocaleLowerCase("tr-TR") === selectedDesk.toLocaleLowerCase("tr-TR")
    );
  }, [sources, selectedDesk]);

  const countByDesk = (deskLabel: string) =>
    sources.filter(
      (s) => s.desk.toLocaleLowerCase("tr-TR") === deskLabel.toLocaleLowerCase("tr-TR")
    ).length;

  return (
    <section>
      {/* Üst Masa Filtreleri + Yeni Kaynak Butonu */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] px-6 py-4">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDesk("Tümü")}
            className={`border px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
              selectedDesk === "Tümü"
                ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Tümü ({sources.length})
          </button>

          {DESKS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDesk(d)}
              className={`border px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                selectedDesk === d
                  ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                  : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {d} ({countByDesk(d)})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSources()}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-[10.5px] font-semibold uppercase text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setFormOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Yeni Kaynak</span>
          </button>
        </div>
      </div>

      {/* Yeni Kaynak Formu */}
      {formOpen && (
        <form
          onSubmit={handleAddSource}
          className="border-b border-[var(--grid-line)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-4 animate-content-fade"
        >
          <div className="flex items-center justify-between border-b border-[var(--grid-line)] pb-3">
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              Yeni RSS / Resmi Blog Kaynağı Ekle
            </span>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Kaynak Adı *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Örn: Anthropic Research Blog"
                className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                RSS / Blog URL *
              </label>
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://.../rss.xml"
                className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Editoryal Masa
              </label>
              <select
                value={desk}
                onChange={(e) => setDesk(e.target.value)}
                className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                {DESKS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Kaynak Türü
              </label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value)}
                className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              >
                {SOURCE_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-[2px] border border-[var(--grid-line)] px-4 py-2 font-mono text-xs font-semibold uppercase text-[var(--text-secondary)] cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-5 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Kaynağı Kaydet</span>
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="flex items-start gap-2.5 border-b border-[var(--grid-line)] bg-red-500/10 px-6 py-3.5 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && sources.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-20 font-mono text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
          <span>Kaynaklar yükleniyor...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <Rss className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
          <p className="mt-3 font-display text-lg font-bold">
            Bu masada henüz kayıtlı kaynak yok
          </p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Yukarıdaki &ldquo;Yeni Kaynak&rdquo; butonuyla RSS veya resmi blog ekleyebilirsiniz.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--grid-line)]">
          {filtered.map((item) => {
            const busy = busyId === item.id;
            return (
              <div
                key={item.id}
                className="arch-cell flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <span
                      className={`border px-2 py-0.5 font-semibold ${
                        item.is_active
                          ? "border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "border-[var(--grid-line)] bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                      }`}
                    >
                      {item.is_active ? "Aktif" : "Pasif"}
                    </span>
                    <span className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-primary)]">
                      {item.desk}
                    </span>
                    <span className="text-[var(--accent)] font-semibold">
                      {item.source_type}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-center gap-2">
                    <h3 className="truncate font-display text-base font-bold text-[var(--text-primary)]">
                      {item.name}
                    </h3>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 text-[var(--text-muted)] hover:text-[var(--accent)]"
                      title="Kaynağı aç"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-muted)]">
                    {item.url}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleActive(item)}
                    className="rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer disabled:opacity-50"
                  >
                    {item.is_active ? "Pasife Al" : "Aktif Et"}
                  </button>

                  {confirmDeleteId === item.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(item.id)}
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
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-muted)] hover:border-red-500 hover:text-red-600 cursor-pointer"
                      aria-label="Kaynağı sil"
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
  );
}
