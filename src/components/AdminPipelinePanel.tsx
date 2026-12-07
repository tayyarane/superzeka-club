"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FastForward,
  Loader2,
  Play,
  Radio,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Square,
  StepForward,
} from "lucide-react";

type XPostFormat = "single_image_clean_reply" | "single_card";

interface PipelineJobItem {
  id: string;
  job_type: string;
  status: string;
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string | null;
}

interface PipelineCounts {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
}

interface AdminPipelinePanelProps {
  onArticleCreated: () => Promise<void>;
  onToast: (kind: "ok" | "err", text: string) => void;
}

const JOB_LABELS: Record<string, string> = {
  scan_sources: "01 / Kaynak Tara (RSS + Bora)",
  fact_check: "02 / Ön Doğrulama (Arda)",
  editor_select: "03 / Sabah Seçkisi (Kaan GYY)",
  research_topic: "04 / 5 Kutulu Dossier (Kerem)",
  write_article: "05 / İhtisas Yazımı (6 Masa)",
  post_fact_check: "06 / T1–T2 Doğrulama (Arda)",
  editor_review: "07 / K1–K6 Baskı Onayı (Kaan)",
  generate_cover_image: "08 / Hibrit Kapak (İpek)",
  generate_distribution: "09 / Sosyal Dağıtım (Ece)",
};

function formatTime(raw: string | null): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(d);
}

export function AdminPipelinePanel({
  onArticleCreated,
  onToast,
}: AdminPipelinePanelProps) {
  const [jobs, setJobs] = useState<PipelineJobItem[]>([]);
  const [counts, setCounts] = useState<PipelineCounts>({
    pending: 0,
    processing: 0,
    completed: 0,
    failed: 0,
  });
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [ticking, setTicking] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [liveStatusLine, setLiveStatusLine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Tam Otonom Cron Anahtarı (Her 2 saatte bir: 0 */2 * * *)
  const [cronEnabled, setCronEnabled] = useState<boolean>(true);
  const [cronLastRunAt, setCronLastRunAt] = useState<string | null>(null);
  const [togglingCron, setTogglingCron] = useState<boolean>(false);

  // X Dağıtım Format & Günlük Kota Kontrolü (`site_settings.x_automation`)
  const [xPostFormat, setXPostFormat] = useState<XPostFormat>("single_image_clean_reply");
  const [xDailyLimit, setXDailyLimit] = useState<number>(8);
  const [xPostedToday, setXPostedToday] = useState<number>(0);
  const [savedXFormat, setSavedXFormat] = useState<XPostFormat>("single_image_clean_reply");
  const [savedXLimit, setSavedXLimit] = useState<number>(8);
  const [savingXSettings, setSavingXSettings] = useState<boolean>(false);

  const stopAutoRef = useRef(false);

  const loadXSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/x", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        postFormat?: XPostFormat;
        dailyLimit?: number;
        postedToday?: number;
      };
      if (
        json.postFormat === "single_image_clean_reply" ||
        json.postFormat === "single_card"
      ) {
        setXPostFormat(json.postFormat);
        setSavedXFormat(json.postFormat);
      }
      if (typeof json.dailyLimit === "number" && Number.isFinite(json.dailyLimit)) {
        const clamped = Math.max(1, Math.min(20, Math.floor(json.dailyLimit)));
        setXDailyLimit(clamped);
        setSavedXLimit(clamped);
      }
      if (typeof json.postedToday === "number" && Number.isFinite(json.postedToday)) {
        setXPostedToday(json.postedToday);
      }
    } catch {
      // Sessizce varsayılanları koru
    }
  }, []);

  const handleSaveXSettings = async (
    nextFormat: XPostFormat = xPostFormat,
    nextLimit: number = xDailyLimit
  ) => {
    if (savingXSettings) return;
    const clampedLimit = Math.max(1, Math.min(20, Math.floor(Number(nextLimit) || 8)));
    setSavingXSettings(true);
    try {
      const res = await fetch("/api/admin/x", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          x_post_format: nextFormat,
          daily_limit: clampedLimit,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        postFormat?: XPostFormat;
        dailyLimit?: number;
        postedToday?: number;
        error?: string;
      };
      if (!res.ok) {
        onToast("err", json.error ?? "X format ve kota ayarları kaydedilemedi.");
        return;
      }
      const confirmedFormat =
        json.postFormat === "single_card" ||
        json.postFormat === "single_image_clean_reply"
          ? json.postFormat
          : nextFormat;
      const confirmedLimit =
        typeof json.dailyLimit === "number" ? json.dailyLimit : clampedLimit;
      setXPostFormat(confirmedFormat);
      setSavedXFormat(confirmedFormat);
      setXDailyLimit(confirmedLimit);
      setSavedXLimit(confirmedLimit);
      if (typeof json.postedToday === "number") {
        setXPostedToday(json.postedToday);
      }
      onToast(
        "ok",
        `X ayarları kaydedildi: ${
          confirmedFormat === "single_image_clean_reply"
            ? "Tek Görsel + Temiz Yanıt"
            : "Tek Kart"
        } • Günlük kota: ${confirmedLimit}`
      );
    } catch {
      onToast("err", "X ayarları kaydedilirken ağ hatası oluştu.");
    } finally {
      setSavingXSettings(false);
    }
  };

  const loadCronStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/pipeline/cron", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        enabled?: boolean;
        last_run_at?: string | null;
      };
      if (typeof json.enabled === "boolean") {
        setCronEnabled(json.enabled);
      }
      setCronLastRunAt(json.last_run_at ?? null);
    } catch {
      // Sessizce mevcut durumu koru
    }
  }, []);

  const handleToggleCron = async () => {
    if (togglingCron) return;
    const nextEnabled = !cronEnabled;
    setTogglingCron(true);
    try {
      const res = await fetch("/api/admin/pipeline/cron", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        enabled?: boolean;
        error?: string;
      };
      if (!res.ok) {
        onToast("err", json.error ?? "Otonom Cron durumu değiştirilemedi.");
        return;
      }
      const confirmed = typeof json.enabled === "boolean" ? json.enabled : nextEnabled;
      setCronEnabled(confirmed);
      onToast(
        "ok",
        confirmed
          ? "Otonom Cron AKTİF edildi (her 2 saatte bir otomatik çalışır)."
          : "Otonom Cron DURAKLATILDI."
      );
    } catch {
      onToast("err", "Cron durumu güncellenirken ağ hatası oluştu.");
    } finally {
      setTogglingCron(false);
    }
  };

  const loadJobs = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/pipeline", { cache: "no-store" });
      const json = (await res.json()) as {
        jobs?: PipelineJobItem[];
        counts?: PipelineCounts;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Kuyruk durumu alınamadı.");
        return;
      }
      setError(null);
      setJobs(json.jobs ?? []);
      setCounts(
        json.counts ?? { pending: 0, processing: 0, completed: 0, failed: 0 }
      );
    } catch {
      setError("Kuyruk verisine bağlanılamadı.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJobs();
    void loadCronStatus();
    void loadXSettings();
  }, [loadJobs, loadCronStatus, loadXSettings]);

  useEffect(() => {
    return () => {
      stopAutoRef.current = true;
    };
  }, []);

  const handleStartScan = async () => {
    if (starting || autoRunning) return;
    setStarting(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/pipeline", { method: "POST" });
      const json = (await res.json()) as {
        job?: PipelineJobItem;
        dispatched?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        const msg = json.error ?? "Tarama başlatılamadı.";
        setError(msg);
        onToast("err", msg);
        return;
      }
      if (json.dispatched) {
        const msg =
          json.message ?? "GitHub Actions otonom haber motoru tetiklendi.";
        setLiveStatusLine(msg);
        onToast("ok", msg);
      } else {
        setLiveStatusLine("Yeni scan_sources işi kuyruğa eklendi.");
        onToast("ok", "Tarama işi kuyruğa eklendi. Adımları şimdi işleyebilirsiniz.");
      }
      await loadJobs();
    } catch {
      onToast("err", "Tarama başlatılırken ağ hatası oluştu.");
    } finally {
      setStarting(false);
    }
  };

  const runSingleTick = useCallback(async (): Promise<{
    remainingPending: number;
    status: string;
    jobType?: string;
  }> => {
    setTicking(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/pipeline/tick", { method: "POST" });
      const json = (await res.json()) as {
        status?: string;
        jobType?: string;
        message?: string;
        result?: Record<string, unknown>;
        error?: string;
        remainingPending?: number;
      };

      await loadJobs();

      if (json.status === "idle") {
        setLiveStatusLine(json.message ?? "Kuyrukta bekleyen iş yok.");
        return { remainingPending: 0, status: "idle" };
      }

      if (!res.ok || json.status === "failed") {
        const errText = json.error ?? "Adım işlenirken hata oluştu.";
        setError(errText);
        setLiveStatusLine(`Hata (${json.jobType ?? "iş"}): ${errText}`);
        onToast("err", errText);
        return {
          remainingPending: json.remainingPending ?? 0,
          status: "failed",
          jobType: json.jobType,
        };
      }

      const msg =
        typeof json.result?.message === "string"
          ? json.result.message
          : `${json.jobType} tamamlandı.`;
      setLiveStatusLine(msg);

      if (
        json.jobType === "write_article" ||
        json.jobType === "generate_cover_image" ||
        json.jobType === "generate_distribution"
      ) {
        await onArticleCreated();
      }

      return {
        remainingPending: json.remainingPending ?? 0,
        status: json.status ?? "completed",
        jobType: json.jobType,
      };
    } catch {
      const msg = "Tick isteği sırasında bağlantı hatası oluştu.";
      setError(msg);
      onToast("err", msg);
      return { remainingPending: 0, status: "failed" };
    } finally {
      setTicking(false);
    }
  }, [loadJobs, onArticleCreated, onToast]);

  const handleStepOnce = async () => {
    if (ticking || autoRunning) return;
    const outcome = await runSingleTick();
    if (outcome.status === "completed") {
      onToast("ok", `${outcome.jobType ?? "Adım"} tamamlandı.`);
    }
  };

  const handleAutoFlow = async () => {
    if (autoRunning) {
      stopAutoRef.current = true;
      setLiveStatusLine("Otomatik akış mevcut adımdan sonra durduruluyor...");
      return;
    }

    stopAutoRef.current = false;
    setAutoRunning(true);
    setLiveStatusLine("Otonom Haber Merkezi otomatik akış başladı...");

    try {
      // Kuyruk boşsa otomatik olarak önce bir scan_sources başlat
      let pendingNow = counts.pending;
      if (pendingNow === 0) {
        const startRes = await fetch("/api/admin/pipeline", { method: "POST" });
        if (!startRes.ok) {
          const j = (await startRes.json().catch(() => ({}))) as { error?: string };
          onToast("err", j.error ?? "Tarama işi başlatılamadı.");
          return;
        }
        await loadJobs();
        pendingNow = 1;
      }

      let stepsExecuted = 0;
      const MAX_AUTO_STEPS = 25;

      while (!stopAutoRef.current && pendingNow > 0 && stepsExecuted < MAX_AUTO_STEPS) {
        stepsExecuted += 1;
        const outcome = await runSingleTick();
        pendingNow = outcome.remainingPending;

        if (outcome.status === "idle" || pendingNow === 0) {
          break;
        }
      }

      if (stopAutoRef.current) {
        onToast("ok", `Otomatik akış kullanıcı tarafından durduruldu (${stepsExecuted} adım).`);
      } else {
        onToast("ok", `Otonom akış tamamlandı (${stepsExecuted} adım işlendi).`);
      }
    } finally {
      setAutoRunning(false);
      stopAutoRef.current = false;
    }
  };

  return (
    <div className="border-b border-[var(--grid-line)] bg-[var(--bg-surface)]/80">
      {/* Üst Başlık ve Kontrol Butonları */}
      <div className="flex flex-col gap-4 border-b border-[var(--grid-line)] px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Radio className="h-3.5 w-3.5" />
            <span>OTONOM HABER MERKEZİ • KUYRUK + PGVECTOR HAFIZA</span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Tam otonom boru hattı (2 saatlik cron): Kaynak Tara → Arda Doğrula → Kaan Seç →
            Muhabir Yaz → İpek 16:9 Kapak → Ece Sosyal Dağıtım.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={togglingCron}
            onClick={() => void handleToggleCron()}
            title={
              cronLastRunAt
                ? `Zamanlama: Her 2 saatte bir (0 */2 * * *) • Son çalışma: ${formatTime(
                    cronLastRunAt
                  )}`
                : "Zamanlama: Her 2 saatte bir (0 */2 * * *)"
            }
            className={`inline-flex items-center gap-2 rounded-[2px] border px-3 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-60 ${
              cronEnabled
                ? "border-emerald-600/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20"
                : "border-amber-500/45 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
            }`}
          >
            {togglingCron ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <span
                className={`h-2 w-2 rounded-full ${
                  cronEnabled ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                }`}
              />
            )}
            <span>
              Otonom Cron: {cronEnabled ? "AKTİF" : "DURAKLATILDI"}
            </span>
          </button>
          <button
            type="button"
            disabled={starting || autoRunning}
            onClick={() => void handleStartScan()}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--text-primary)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-50"
          >
            {starting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 text-[var(--accent)]" />
            )}
            <span>Taramayı Başlat</span>
          </button>

          <button
            type="button"
            disabled={ticking || autoRunning || counts.pending === 0}
            onClick={() => void handleStepOnce()}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer disabled:opacity-45"
          >
            {ticking && !autoRunning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <StepForward className="h-3.5 w-3.5" />
            )}
            <span>Sonraki Adımı İşle</span>
          </button>

          <button
            type="button"
            onClick={() => void handleAutoFlow()}
            className={`inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
              autoRunning
                ? "bg-red-600 text-white hover:bg-red-700"
                : "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
            }`}
          >
            {autoRunning ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                <span>Akışı Durdur</span>
              </>
            ) : (
              <>
                <FastForward className="h-3.5 w-3.5" />
                <span>Otomatik Akıt</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadJobs()}
            title="Kuyruğu yenile"
            className="inline-flex h-[34px] w-[34px] items-center justify-center border border-[var(--grid-line)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Canlı Sayaç + Durum Satırı */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] bg-[var(--bg-canvas)]/70 px-6 py-2.5 font-mono text-[10.5px]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-amber-600 dark:text-amber-400 font-semibold">
            BEKLEYEN: {counts.pending}
          </span>
          <span className="text-[var(--accent)] font-semibold">
            İŞLENEN: {counts.processing}
          </span>
          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
            TAMAMLANAN: {counts.completed}
          </span>
          <span className="text-red-600 dark:text-red-400 font-semibold">
            HATALI: {counts.failed}
          </span>
        </div>

        {liveStatusLine && (
          <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
            {(ticking || autoRunning) && (
              <Loader2 className="h-3 w-3 animate-spin text-[var(--accent)]" />
            )}
            <span className="truncate max-w-md">{liveStatusLine}</span>
          </span>
        )}
      </div>

      {/* X Format & Günlük Kota Kontrol Şeridi (`site_settings.x_automation`) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>X FORMAT &amp; KOTA</span>
          </span>

          <div
            role="group"
            aria-label="X paylaşım formatı"
            className="inline-flex border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] p-0.5"
          >
            <button
              type="button"
              disabled={savingXSettings}
              onClick={() => {
                setXPostFormat("single_image_clean_reply");
                void handleSaveXSettings("single_image_clean_reply", xDailyLimit);
              }}
              className={`px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-60 ${
                xPostFormat === "single_image_clean_reply"
                  ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Tek Görsel + Yanıt
            </button>
            <button
              type="button"
              disabled={savingXSettings}
              onClick={() => {
                setXPostFormat("single_card");
                void handleSaveXSettings("single_card", xDailyLimit);
              }}
              className={`px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-60 ${
                xPostFormat === "single_card"
                  ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Tek Kart
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
            BUGÜN: <strong className="text-[var(--text-primary)]">{xPostedToday}</strong> /{" "}
            {savedXLimit}
          </span>

          <label className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)]">
            <span>GÜNLÜK KOTA:</span>
            <input
              type="number"
              min={1}
              max={20}
              disabled={savingXSettings}
              value={xDailyLimit}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) {
                  setXDailyLimit(Math.max(1, Math.min(20, Math.floor(v))));
                }
              }}
              className="w-16 rounded-[2px] border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] px-2 py-1 text-center font-mono text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <button
            type="button"
            disabled={
              savingXSettings ||
              (xPostFormat === savedXFormat && xDailyLimit === savedXLimit)
            }
            onClick={() => void handleSaveXSettings(xPostFormat, xDailyLimit)}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-[var(--text-primary)] px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-default"
          >
            {savingXSettings ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Save className="h-3 w-3" />
            )}
            <span>Kaydet</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 border-b border-[var(--grid-line)] bg-red-500/10 px-6 py-2.5 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Son 20 Kuyruk İşi Canlı Log Akışı */}
      <div className="max-h-64 overflow-y-auto divide-y divide-[var(--grid-line)]">
        {loading && jobs.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-8 font-mono text-xs text-[var(--text-muted)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
            <span>Kuyruk geçmişi yükleniyor...</span>
          </div>
        ) : jobs.length === 0 ? (
          <div className="px-6 py-7 text-center font-mono text-xs text-[var(--text-muted)]">
            Henüz kuyruk kaydı yok. Otonom haber akışını başlatmak için{" "}
            <strong className="text-[var(--text-primary)]">Taramayı Başlat</strong> veya{" "}
            <strong className="text-[var(--accent)]">Otomatik Akıt</strong> butonuna basın.
          </div>
        ) : (
          jobs.map((job) => {
            const summaryMsg =
              typeof job.result?.message === "string"
                ? job.result.message
                : job.error_message
                  ? job.error_message
                  : job.status === "pending"
                    ? "Sırada bekliyor..."
                    : job.status === "processing"
                      ? "Şu an çalışıyor..."
                      : "Tamamlandı.";

            const usedModel =
              typeof job.result?.usedModel === "string"
                ? `${job.result.usedProvider ?? ""}/${job.result.usedModel}`
                : null;

            return (
              <div
                key={job.id}
                className="flex flex-col gap-1.5 px-6 py-3 sm:flex-row sm:items-center sm:justify-between text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
                    <span
                      className={`inline-flex items-center gap-1 border px-1.5 py-0.5 font-semibold ${
                        job.status === "completed"
                          ? "border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : job.status === "failed"
                            ? "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400"
                            : job.status === "processing"
                              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                              : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {job.status === "completed" ? (
                        <CheckCircle2 className="h-2.5 w-2.5" />
                      ) : job.status === "processing" ? (
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      ) : job.status === "failed" ? (
                        <AlertCircle className="h-2.5 w-2.5" />
                      ) : (
                        <Clock className="h-2.5 w-2.5" />
                      )}
                      {job.status}
                    </span>

                    <span className="font-bold text-[var(--text-primary)]">
                      {JOB_LABELS[job.job_type] ?? job.job_type}
                    </span>

                    {usedModel && (
                      <span className="border border-[var(--grid-line)] px-1.5 py-0.5 text-[9.5px] text-[var(--text-muted)]">
                        {usedModel}
                      </span>
                    )}
                  </div>

                  <p
                    className={`mt-1 truncate text-xs ${
                      job.status === "failed"
                        ? "text-red-600 dark:text-red-400"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    {summaryMsg}
                  </p>
                </div>

                <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                  {formatTime(job.completed_at ?? job.created_at)}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
