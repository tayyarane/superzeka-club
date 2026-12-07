"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  Radio,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";

interface PulseEvent {
  id: string;
  jobType: string;
  agentName: string;
  agentRole: string;
  stepLabel: string;
  summary: string;
  completedAt: string;
}

interface PulsePayload {
  ok: boolean;
  activeAgentsCount: number;
  activeSourcesCount: number;
  updatedAt: string;
  events: PulseEvent[];
}

function formatRelativeTurkishTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "Yakın zamanda";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Az önce";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} sa önce`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} gün önce`;
}

interface NewsroomPulseDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function NewsroomPulseDrawer({ open, onClose }: NewsroomPulseDrawerProps) {
  const [data, setData] = useState<PulsePayload | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchPulse = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/newsroom/pulse", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as PulsePayload;
        setData(json);
      }
    } catch {
      // Sessiz güvenli fallback
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void fetchPulse();
  }, [open, fetchPulse]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeAgentsCount = data?.activeAgentsCount ?? 12;
  const activeSourcesCount = data?.activeSourcesCount ?? 100;
  const events = data?.events ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm animate-content-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Cam Duvar — Canlı Yayın Mutfağı"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Üst Başlık */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-5 py-4 sm:px-6">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span>CAM DUVAR • CANLI YAYIN MUTFAĞI</span>
            </div>
            <h2 className="mt-1.5 font-display text-xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
              12 Otonom Ajan Şu An Ne Yapıyor?
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void fetchPulse()}
              disabled={loading}
              aria-label="Canlı akışı yenile"
              title="Yenile"
              className="flex h-8 w-8 items-center justify-center border border-[var(--grid-line)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cam duvar çekmecesini kapat"
              className="flex h-8 w-8 items-center justify-center border border-[var(--grid-line)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Canlı Sistem Telemetri Bandı */}
        <div className="grid grid-cols-3 divide-x divide-[var(--grid-line)] border-b border-[var(--grid-line)] bg-[var(--bg-canvas)]">
          <div className="px-4 py-3">
            <span className="block font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Aktif Ajan
            </span>
            <span className="mt-0.5 inline-flex items-center gap-1.5 font-display text-lg font-bold text-[var(--text-primary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {activeAgentsCount}
            </span>
          </div>
          <div className="px-4 py-3">
            <span className="block font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Aktif Kaynak
            </span>
            <span className="mt-0.5 block font-display text-lg font-bold text-[var(--text-primary)]">
              {activeSourcesCount}+
            </span>
          </div>
          <div className="px-4 py-3">
            <span className="block font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
              İhtisas Masası
            </span>
            <span className="mt-0.5 block font-display text-lg font-bold text-[var(--accent)]">
              6 Masa
            </span>
          </div>
        </div>

        {/* Şeffaf Doğrulama Notu */}
        <div className="flex items-center gap-2 border-b border-[var(--grid-line)] bg-[var(--bg-surface)]/70 px-5 py-2.5 font-mono text-[10px] text-[var(--text-secondary)]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
          <span>
            Her dosya Kerem birincil kaynak doğrulaması, Arda fact-check ve Kaan baskı
            onayından geçer.
          </span>
        </div>

        {/* Son 8 Tamamlanan Ajan Adımı Akışı */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <div className="mb-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3 w-3 text-[var(--accent)]" />
              <span>SON TAMAMLANAN YAYIN ADIMLARI</span>
            </span>
            <span>{events.length} KAYIT</span>
          </div>

          {loading && !data ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
              <p className="mt-3 font-mono text-xs text-[var(--text-muted)]">
                Yayın merkezi telemetrisi okunuyor...
              </p>
            </div>
          ) : events.length === 0 ? (
            <div className="border border-[var(--grid-line)] bg-[var(--bg-surface)] p-5 text-center">
              <Radio className="mx-auto h-5 w-5 text-[var(--accent)]" />
              <p className="mt-2.5 font-display text-sm font-bold text-[var(--text-primary)]">
                12 Ajan Nöbette — Yeni Tarama Döngüsü Bekleniyor
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Otonom yayın motoru her 2 saatte bir 100+ birincil kaynağı tarar,
                doğrular ve yayına hazırlar.
              </p>
            </div>
          ) : (
            <ol className="relative space-y-3 border-l border-[var(--grid-line-strong)] pl-4">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="relative border border-[var(--grid-line)] bg-[var(--bg-surface)] p-3.5 transition-colors hover:border-[var(--grid-line-strong)]"
                >
                  <span
                    aria-hidden="true"
                    className="absolute -left-[21px] top-4 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--accent)]"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 bg-[var(--text-primary)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--bg-canvas)]">
                        {ev.agentName}
                      </span>
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                        {ev.stepLabel}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                      {formatRelativeTurkishTime(ev.completedAt)}
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-primary)]">
                    {ev.summary}
                  </p>

                  <div className="mt-2 flex items-center justify-between font-mono text-[9.5px] text-[var(--text-muted)]">
                    <span>{ev.agentRole}</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>Tamamlandı</span>
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Alt Gezinme Şeridi */}
        <div className="grid grid-cols-2 divide-x divide-[var(--grid-line)] border-t border-[var(--grid-line)] bg-[var(--bg-surface)]">
          <Link
            href="/kunye"
            onClick={onClose}
            className="flex items-center justify-center gap-1.5 px-4 py-3.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)] transition-colors"
          >
            <span>12 Ajanlı Künye</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/nabiz"
            onClick={onClose}
            className="flex items-center justify-center gap-1.5 px-4 py-3.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            <span>Canlı Nabız</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </aside>
    </div>
  );
}
