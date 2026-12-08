"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  Download,
  HardDrive,
  Radar,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import { localOpenWeightModels } from "@/data/dizin";
import type { AiTool } from "@/types/content";

interface HardwareProfile {
  id: string;
  label: string;
  sublabel: string;
  vramGb: number;
  ramGb: number;
}

const HARDWARE_PROFILES: HardwareProfile[] = [
  {
    id: "entry-4",
    label: "4 GB",
    sublabel: "Giriş Laptop",
    vramGb: 4,
    ramGb: 8,
  },
  {
    id: "mid-8",
    label: "8 GB",
    sublabel: "RTX 3060 / 4060",
    vramGb: 8,
    ramGb: 16,
  },
  {
    id: "pro-16",
    label: "12–16 GB",
    sublabel: "RTX 4070/4080 • Mac 16GB",
    vramGb: 16,
    ramGb: 16,
  },
  {
    id: "workstation-24",
    label: "24 GB",
    sublabel: "RTX 3090/4090 • Mac 32GB",
    vramGb: 24,
    ramGb: 32,
  },
  {
    id: "studio-48",
    label: "48 GB+",
    sublabel: "Mac Studio / İş İstasyonu",
    vramGb: 48,
    ramGb: 64,
  },
];

const MANUAL_VRAM_OPTIONS = [4, 6, 8, 12, 16, 24, 32, 48, 64] as const;
const MANUAL_RAM_OPTIONS = [8, 12, 16, 24, 32, 64, 128] as const;

type FitTier = "smooth" | "borderline" | "insufficient";

interface ScanResult {
  renderer: string;
  estimatedVramGb: number;
  detectedRamGb: number | null;
  note: string;
}

function inferHardwareFromBrowser(): ScanResult {
  let renderer = "";
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl2") as WebGLRenderingContext | null) ??
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ??
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) {
        renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? "").trim();
      } else {
        renderer = String(gl.getParameter(gl.RENDERER) ?? "").trim();
      }
    }
  } catch {
    renderer = "";
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const detectedRamGb =
    typeof nav.deviceMemory === "number" && Number.isFinite(nav.deviceMemory)
      ? nav.deviceMemory
      : null;

  const lower = renderer.toLowerCase();
  let estimatedVramGb = 8;
  let note = "Tarayıcı WebGL profili üzerinden en yakın VRAM eşiği tahmin edildi.";

  if (
    /(rtx\s*5090|rtx\s*6000|a100|h100|h200|a6000|m[1-4]\s*ultra|apple\s*m[1-4]\s*ultra)/i.test(
      lower
    )
  ) {
    estimatedVramGb = 48;
    note = "Üst seviye iş istasyonu / Ultra GPU algılandı.";
  } else if (
    /(rtx\s*4090|rtx\s*3090|rtx\s*a5000|rx\s*7900\s*xtx|m[1-4]\s*max|apple\s*m[1-4]\s*max)/i.test(
      lower
    )
  ) {
    estimatedVramGb = 24;
    note = "24 GB sınıfı yüksek bellekli GPU algılandı.";
  } else if (
    /(rtx\s*5080|rtx\s*4080|rtx\s*4070\s*ti\s*super|rx\s*7900\s*xt|rx\s*7800|rtx\s*a4000|m[1-4]\s*pro|apple\s*m[1-4]\s*pro)/i.test(
      lower
    )
  ) {
    estimatedVramGb = 16;
    note = "16 GB VRAM / Unified Memory sınıfı GPU algılandı.";
  } else if (
    /(rtx\s*4070|rtx\s*3080|rtx\s*3060\s*12|rx\s*6700|rx\s*6800|rx\s*7700|arc\s*a770)/i.test(
      lower
    )
  ) {
    estimatedVramGb = 12;
    note = "12 GB sınıfı masaüstü/dizüstü GPU algılandı.";
  } else if (
    /(rtx\s*4060|rtx\s*3070|rtx\s*3060|rtx\s*3050|rtx\s*2080|rtx\s*2070|rtx\s*2060|rx\s*6600|rx\s*7600|gtx\s*1660|gtx\s*1080|gtx\s*1070)/i.test(
      lower
    )
  ) {
    estimatedVramGb = 8;
    note = "8 GB sınıfı oyun/üretim GPU algılandı.";
  } else if (/(apple\s*m[1-4]|apple\s*gpu)/i.test(lower)) {
    if (detectedRamGb && detectedRamGb >= 32) {
      estimatedVramGb = 24;
      note = "Apple Silicon Unified Memory (32 GB+) profili tahmin edildi.";
    } else if (detectedRamGb && detectedRamGb >= 16) {
      estimatedVramGb = 12;
      note = "Apple Silicon Unified Memory (16 GB) profili tahmin edildi.";
    } else {
      estimatedVramGb = 8;
      note = "Apple Silicon algılandı (dilersen 16/24/48 GB profilini seçebilirsin).";
    }
  } else if (
    /(intel|uhd|iris|hd\s*graphics|radeon\s*graphics|vega|gtx\s*1650|gtx\s*1050|mx\d{3}|swiftshader|llvmpipe|angle)/i.test(
      lower
    )
  ) {
    estimatedVramGb = detectedRamGb && detectedRamGb >= 16 ? 8 : 4;
    note = "Entegre veya giriş seviyesi grafik yongası algılandı; hafif 4B–8B modeller önerilir.";
  } else if (detectedRamGb) {
    if (detectedRamGb >= 32) estimatedVramGb = 24;
    else if (detectedRamGb >= 16) estimatedVramGb = 12;
    else if (detectedRamGb >= 8) estimatedVramGb = 8;
    else estimatedVramGb = 4;
    note = "Tarayıcı gizlilik politikası GPU adını maskeledi; RAM değerine göre profil önerildi.";
  }

  return {
    renderer: renderer || "Maskelenmiş Tarayıcı GPU'su",
    estimatedVramGb,
    detectedRamGb,
    note,
  };
}

function classifyFit(minVramGb: number, selectedVramGb: number): FitTier {
  if (minVramGb <= selectedVramGb * 0.85) return "smooth";
  if (minVramGb <= selectedVramGb) return "borderline";
  return "insufficient";
}

interface HardwareModelMatcherProps {
  tools: AiTool[];
}

export function HardwareModelMatcher({ tools }: HardwareModelMatcherProps) {
  // Sayfa ilk açıldığında kompakt tek satırlık banner (varsayılan kapalı)
  const [expanded, setExpanded] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<FitTier>("smooth");
  const [selectedVram, setSelectedVram] = useState<number>(8);
  const [selectedRam, setSelectedRam] = useState<number>(16);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#donanim-testi") {
      setExpanded(true);
    }
  }, []);

  const hardwareModels = useMemo(() => {
    // 48 GB VRAM üstündeki sunucu/küme modelleri masaüstü yerel listede gösterilmez
    const liveLocal = tools.filter(
      (t) =>
        typeof t.minVramGb === "number" &&
        t.minVramGb > 0 &&
        t.minVramGb <= 48 &&
        t.pricing === "Ücretsiz" &&
        (t.ollamaCmd || t.hfDownloadUrl || t.isOpenWeights)
    );
    return liveLocal.length > 0 ? liveLocal : localOpenWeightModels;
  }, [tools]);

  const evaluatedModels = useMemo(() => {
    return hardwareModels
      .map((model) => {
        const minVram = model.minVramGb ?? 6;
        const minRam = model.minRamGb ?? Math.max(8, minVram * 2);
        const fit = classifyFit(minVram, selectedVram);
        return { model, minVram, minRam, fit };
      })
      .sort((a, b) => {
        if (a.fit === "insufficient" && b.fit === "insufficient") {
          return a.minVram - b.minVram;
        }
        const scoreA = a.model.turkishScore ?? 0;
        const scoreB = b.model.turkishScore ?? 0;
        return scoreB - scoreA || b.minVram - a.minVram;
      });
  }, [hardwareModels, selectedVram]);

  const counts = useMemo(() => {
    let smooth = 0;
    let borderline = 0;
    let insufficient = 0;
    for (const row of evaluatedModels) {
      if (row.fit === "smooth") smooth += 1;
      else if (row.fit === "borderline") borderline += 1;
      else insufficient += 1;
    }
    return { smooth, borderline, insufficient };
  }, [evaluatedModels]);

  const tabModels = useMemo(
    () => evaluatedModels.filter((row) => row.fit === activeTab),
    [evaluatedModels, activeTab]
  );

  const handleAutoScan = () => {
    const result = inferHardwareFromBrowser();
    setScanResult(result);
    setSelectedVram(result.estimatedVramGb);
    if (result.detectedRamGb) {
      const nearestRam =
        MANUAL_RAM_OPTIONS.find((opt) => opt >= result.detectedRamGb!) ?? 16;
      setSelectedRam(nearestRam);
    } else {
      setSelectedRam(Math.max(8, result.estimatedVramGb >= 24 ? 32 : 16));
    }
    setActiveTab("smooth");
    setExpanded(true);
  };

  const handleCopyCommand = async (slug: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = cmd;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedSlug(slug);
    window.setTimeout(() => {
      setCopiedSlug((prev) => (prev === slug ? null : prev));
    }, 1800);
  };

  const selectProfile = (profile: HardwareProfile) => {
    setSelectedVram(profile.vramGb);
    setSelectedRam(profile.ramGb);
  };

  return (
    <section
      id="donanim-testi"
      aria-label="Bilgisayarını Test Et — Ücretsiz Yerel AI Model Eşleştirici"
      className="border-b border-[var(--grid-line)] bg-[var(--bg-surface)]"
    >
      {/* Tek Satırlık Kompakt Banner (Her zaman görünür; kapalıyken sadece bu şerit durur) */}
      <div className="flex flex-col gap-3 px-6 py-3.5 sm:px-10 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Cpu className="h-3.5 w-3.5" />
            <span>DİZİN 2.0</span>
          </span>
          <span className="hidden sm:inline text-[var(--text-muted)]">•</span>
          <h2 className="font-display text-sm font-bold tracking-tight text-[var(--text-primary)] sm:text-base">
            Bilgisayarın hangi ücretsiz AI modelini kaldırır?
          </h2>
          <span className="hidden xl:inline font-mono text-[10.5px] text-[var(--text-muted)]">
            ({hardwareModels.length} açık ağırlıklı yerel model • %100 tarayıcı içi)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAutoScan}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-[var(--text-primary)] px-3.5 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer active:scale-[0.98]"
          >
            <Radar className="h-3.5 w-3.5" />
            <span>Bilgisayarımı Otomatik Tara</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3.5 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
              expanded
                ? "border-[var(--text-primary)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                : "border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            }`}
          >
            {expanded ? (
              <>
                <span>Daralt</span>
                <X className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                <span>Donanım Seç / Aç</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Açılır-Kapanır Kompakt Donanım & Model Paneli */}
      {expanded && (
        <div className="border-t border-[var(--grid-line)] bg-[var(--bg-canvas)] animate-content-fade">
          {/* Otomatik Tarama Sonuç Şeridi */}
          {scanResult && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--grid-line)] bg-[var(--accent-soft)] px-6 py-2.5 sm:px-10">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[var(--text-primary)]">
                <span className="font-semibold uppercase tracking-wider text-[var(--accent)]">
                  ALGILANAN:
                </span>
                <span className="font-semibold">{scanResult.renderer}</span>
                {scanResult.detectedRamGb && (
                  <span className="text-[var(--text-secondary)]">
                    • ~{scanResult.detectedRamGb} GB RAM
                  </span>
                )}
                <span className="text-[var(--text-secondary)]">
                  • Tahmini {scanResult.estimatedVramGb} GB VRAM
                </span>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-secondary)]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{scanResult.note}</span>
              </span>
            </div>
          )}

          {/* Hızlı Donanım Profilleri + Manuel VRAM / RAM Seçici */}
          <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] border-b border-[var(--grid-line)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            <div className="px-6 py-4 sm:px-10 lg:col-span-8">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                HIZLI DONANIM PROFİLLERİ
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {HARDWARE_PROFILES.map((profile) => {
                  const isSelected = selectedVram === profile.vramGb;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => selectProfile(profile)}
                      className={`flex flex-col items-start border px-3 py-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                          : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]"
                      }`}
                    >
                      <span className="font-display text-sm font-bold tracking-tight">
                        {profile.label}
                      </span>
                      <span
                        className={`mt-0.5 font-mono text-[9.5px] leading-tight ${
                          isSelected ? "text-[var(--bg-canvas)]/80" : "text-[var(--text-muted)]"
                        }`}
                      >
                        {profile.sublabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col justify-center gap-2 bg-[var(--bg-surface)] px-6 py-4 lg:col-span-4">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                MANUEL VRAM / RAM
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-secondary)]">
                    <Cpu className="h-3 w-3 text-[var(--accent)]" />
                    VRAM
                  </span>
                  <select
                    value={selectedVram}
                    onChange={(e) => setSelectedVram(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {MANUAL_VRAM_OPTIONS.map((gb) => (
                      <option key={gb} value={gb}>
                        {gb} GB VRAM
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-secondary)]">
                    <HardDrive className="h-3 w-3 text-[var(--accent)]" />
                    RAM
                  </span>
                  <select
                    value={selectedRam}
                    onChange={(e) => setSelectedRam(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {MANUAL_RAM_OPTIONS.map((gb) => (
                      <option key={gb} value={gb}>
                        {gb} GB RAM
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>

          {/* Kompakt 3 Sekmeli Uyumluluk Filtresi */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 sm:px-10">
            <div
              role="tablist"
              aria-label="Donanım uyumluluk sekmeleri"
              className="flex flex-wrap items-stretch divide-x divide-[var(--grid-line)] border-r border-[var(--grid-line)]"
            >
              {(
                [
                  {
                    id: "smooth",
                    label: "Akıcı Çalışır",
                    count: counts.smooth,
                    dotClass: "bg-emerald-500",
                    activeText: "text-emerald-700 dark:text-emerald-400",
                  },
                  {
                    id: "borderline",
                    label: "Sınırda",
                    count: counts.borderline,
                    dotClass: "bg-amber-500",
                    activeText: "text-amber-700 dark:text-amber-400",
                  },
                  {
                    id: "insufficient",
                    label: "Yetersiz",
                    count: counts.insufficient,
                    dotClass: "bg-rose-500",
                    activeText: "text-rose-700 dark:text-rose-400",
                  },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative inline-flex items-center gap-2 px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                      isActive
                        ? `bg-[var(--bg-canvas)] ${tab.activeText}`
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${tab.dotClass}`} />
                    <span>
                      {tab.label} ({tab.count})
                    </span>
                    {isActive && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]" />
                    )}
                  </button>
                );
              })}
            </div>

            <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Seçili: {selectedVram} GB VRAM • {selectedRam} GB RAM
            </span>
          </div>

          {/* Kaydırılabilir 2 Sütunlu Kompakt Kart Kutusu (max-h-[420px]) */}
          <div className="max-h-[420px] overflow-y-auto p-4 sm:p-6">
            {tabModels.length === 0 ? (
              <div className="border border-[var(--grid-line)] bg-[var(--bg-surface)] p-6 text-center">
                <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Bu sekmede eşleşen model bulunmuyor.
                </p>
                <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                  Üstten diğer uyumluluk sekmelerini inceleyebilir veya VRAM değerini değiştirebilirsin.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {tabModels.map(({ model, minVram, minRam, fit }) => {
                  const isCopied = copiedSlug === model.slug;
                  const ramWarning = fit !== "insufficient" && selectedRam < minRam;

                  return (
                    <div
                      key={model.slug}
                      className={`flex flex-col justify-between gap-3 border border-[var(--grid-line)] p-4 transition-colors ${
                        fit === "insufficient"
                          ? "bg-[var(--bg-surface)]/50 opacity-85"
                          : "bg-[var(--bg-surface)] hover:border-[var(--grid-line-strong)]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link
                            href={`/dizin/${model.slug}`}
                            className="group inline-flex items-center gap-1.5 font-display text-base font-bold tracking-tight text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                          >
                            <span className="truncate">{model.name}</span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
                          </Link>
                          <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--text-muted)]">
                            {model.maker}
                            {ramWarning ? ` • *${minRam} GB RAM önerilir` : ""}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 font-mono text-[10px]">
                          {model.parametersLabel && (
                            <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-bold text-[var(--text-primary)]">
                              {model.parametersLabel}
                            </span>
                          )}
                          <span className="border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-semibold text-[var(--text-secondary)]">
                            {minVram} GB VRAM
                          </span>
                          <span className="font-bold text-[var(--accent)]">
                            {model.turkishScore !== null
                              ? `${model.turkishScore.toFixed(1)}/10`
                              : "Ön Değerlendirme"}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--grid-line)] pt-2.5">
                        {model.ollamaCmd ? (
                          <button
                            type="button"
                            onClick={() => handleCopyCommand(model.slug, model.ollamaCmd!)}
                            title="Ollama komutunu kopyala"
                            className={`inline-flex max-w-[230px] items-center gap-1.5 border px-2 py-1 font-mono text-[10.5px] transition-colors cursor-pointer ${
                              isCopied
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)]"
                            }`}
                          >
                            <Terminal className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                            <code className="truncate">{model.ollamaCmd}</code>
                            {isCopied ? (
                              <Check className="h-3 w-3 shrink-0" />
                            ) : (
                              <Copy className="h-3 w-3 shrink-0 opacity-70" />
                            )}
                          </button>
                        ) : (
                          <span className="font-mono text-[10px] text-[var(--text-muted)]">
                            Min {minRam} GB RAM • Açık Ağırlık
                          </span>
                        )}

                        <div className="flex items-center gap-2.5">
                          {model.hfDownloadUrl && (
                            <a
                              href={model.hfDownloadUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                            >
                              <Download className="h-3 w-3" />
                              <span>HF ↗</span>
                            </a>
                          )}
                          <Link
                            href={`/dizin/${model.slug}`}
                            className="inline-flex items-center gap-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent)] hover:underline"
                          >
                            <span>Detay</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
