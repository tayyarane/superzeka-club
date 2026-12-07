"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Copy,
  Cpu,
  Download,
  HardDrive,
  Radar,
  ShieldCheck,
  Terminal,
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
    sublabel: "RTX 4070/4080 veya Mac 16GB",
    vramGb: 16,
    ramGb: 16,
  },
  {
    id: "workstation-24",
    label: "24 GB",
    sublabel: "RTX 3090/4090 veya Mac 32GB",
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
    // Tarayıcı Safari/Chrome Apple Silicon'da model adını maskeleyebilir; deviceMemory ile birleştir
    if (detectedRamGb && detectedRamGb >= 32) {
      estimatedVramGb = 24;
      note = "Apple Silicon Unified Memory (32 GB+) profili tahmin edildi.";
    } else if (detectedRamGb && detectedRamGb >= 16) {
      estimatedVramGb = 12;
      note = "Apple Silicon Unified Memory (16 GB) profili tahmin edildi.";
    } else {
      estimatedVramGb = 8;
      note = "Apple Silicon algılandı (tarayıcı tam RAM'i gizler; dilersen 16/24/48 GB seçebilirsin).";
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
  const [selectedVram, setSelectedVram] = useState<number>(8);
  const [selectedRam, setSelectedRam] = useState<number>(16);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [onlyCompatible, setOnlyCompatible] = useState<boolean>(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Canlı Supabase'te donanım verili açık modeller varsa onları kullan, henüz migration koşulmadıysa yerel 12 modeli yedekle
  const hardwareModels = useMemo(() => {
    const liveLocal = tools.filter(
      (t) =>
        typeof t.minVramGb === "number" &&
        t.minVramGb > 0 &&
        (t.ollamaCmd || t.hfDownloadUrl || t.isOpenWeights)
    );
    return liveLocal.length > 0 ? liveLocal : localOpenWeightModels;
  }, [tools]);

  const evaluatedModels = useMemo(() => {
    const tierRank: Record<FitTier, number> = {
      smooth: 0,
      borderline: 1,
      insufficient: 2,
    };

    return hardwareModels
      .map((model) => {
        const minVram = model.minVramGb ?? 6;
        const minRam = model.minRamGb ?? Math.max(8, minVram * 2);
        const fit = classifyFit(minVram, selectedVram);
        return { model, minVram, minRam, fit };
      })
      .sort((a, b) => {
        if (tierRank[a.fit] !== tierRank[b.fit]) {
          return tierRank[a.fit] - tierRank[b.fit];
        }
        if (a.fit === "insufficient") {
          return a.minVram - b.minVram;
        }
        return b.model.turkishScore - a.model.turkishScore || b.minVram - a.minVram;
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

  const visibleModels = useMemo(
    () =>
      onlyCompatible
        ? evaluatedModels.filter((row) => row.fit !== "insufficient")
        : evaluatedModels,
    [evaluatedModels, onlyCompatible]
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
      className="border-b border-[var(--grid-line)] bg-[var(--bg-canvas)]"
    >
      {/* Üst Başlık & Otomatik Tarama Bandı */}
      <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] border-b border-[var(--grid-line)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        <div className="p-6 sm:p-8 lg:col-span-8">
          <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Cpu className="h-3.5 w-3.5" />
            <span>DİZİN 2.0 • YEREL ÜCRETSİZ AI DONANIM EŞLEŞTİRİCİ</span>
          </div>
          <h2 className="mt-2.5 font-display text-2xl font-bold tracking-[-0.03em] leading-[1.08] text-[var(--text-primary)] sm:text-3xl">
            Bilgisayarını Test Et • Hangi Ücretsiz AI Modelini Kaldırır?
          </h2>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
            Abonelik ödemeden, internet kapalıyken kendi bilgisayarında çalıştırabileceğin
            açık ağırlıklı modelleri (Qwen 3, Gemma 3, DeepSeek-R1, Llama 3.3, Mistral)
            ekran kartı belleğine göre saniyeler içinde eşleştir.
          </p>
        </div>

        <div className="flex flex-col justify-between gap-3 bg-[var(--bg-surface)] p-6 sm:p-8 lg:col-span-4">
          <button
            type="button"
            onClick={handleAutoScan}
            className="inline-flex w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer active:scale-[0.99]"
          >
            <Radar className="h-4 w-4" />
            <span>Bilgisayarımı Otomatik Tara</span>
          </button>

          <p className="inline-flex items-start gap-1.5 font-mono text-[10px] leading-relaxed text-[var(--text-muted)]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              %100 tarayıcı içi WebGL &amp; RAM kontrolü. Donanım bilgin hiçbir sunucuya
              gönderilmez.
            </span>
          </p>
        </div>
      </div>

      {/* Otomatik Tarama Sonuç Şeridi */}
      {scanResult && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] bg-[var(--accent-soft)] px-6 py-3 sm:px-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-[var(--text-primary)]">
            <span className="font-semibold uppercase tracking-wider text-[var(--accent)]">
              ALGILANAN DONANIM:
            </span>
            <span className="font-semibold">{scanResult.renderer}</span>
            {scanResult.detectedRamGb && (
              <span className="text-[var(--text-secondary)]">
                • Tarayıcı RAM: ~{scanResult.detectedRamGb} GB
              </span>
            )}
            <span className="text-[var(--text-secondary)]">
              • Tahmini VRAM: {scanResult.estimatedVramGb} GB
            </span>
          </div>
          <span className="font-mono text-[10px] text-[var(--text-secondary)]">
            {scanResult.note}
          </span>
        </div>
      )}

      {/* Hızlı Donanım Profilleri + Manuel VRAM / RAM Seçici */}
      <div className="grid grid-cols-1 divide-y divide-[var(--grid-line)] border-b border-[var(--grid-line)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        <div className="p-5 sm:px-8 sm:py-5 lg:col-span-8">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            HIZLI DONANIM PROFİLLERİ
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {HARDWARE_PROFILES.map((profile) => {
              const isSelected = selectedVram === profile.vramGb;
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => selectProfile(profile)}
                  className={`flex flex-col items-start border p-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                      : "border-[var(--grid-line)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]"
                  }`}
                >
                  <span className="font-display text-base font-bold tracking-tight">
                    {profile.label}
                  </span>
                  <span
                    className={`mt-0.5 font-mono text-[9.5px] leading-snug ${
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

        <div className="flex flex-col justify-center gap-3 bg-[var(--bg-surface)] p-5 sm:px-6 lg:col-span-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            MANUEL VRAM / RAM SEÇİMİ
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                <Cpu className="h-3 w-3 text-[var(--accent)]" />
                VRAM / Unified
              </span>
              <select
                value={selectedVram}
                onChange={(e) => setSelectedVram(Number(e.target.value))}
                className="mt-1.5 w-full border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                {MANUAL_VRAM_OPTIONS.map((gb) => (
                  <option key={gb} value={gb}>
                    {gb} GB VRAM
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                <HardDrive className="h-3 w-3 text-[var(--accent)]" />
                Sistem RAM
              </span>
              <select
                value={selectedRam}
                onChange={(e) => setSelectedRam(Number(e.target.value))}
                className="mt-1.5 w-full border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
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

      {/* 3 Renkli Uyum Özeti & Filtre Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-3 sm:px-8">
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <strong>{counts.smooth}</strong> Akıcı Çalışır
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <strong>{counts.borderline}</strong> Çalışır / Sınırda
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-400">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            <strong>{counts.insufficient}</strong> Donanım Yetersiz
          </span>
        </div>

        <button
          type="button"
          onClick={() => setOnlyCompatible((prev) => !prev)}
          className={`border px-3 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
            onlyCompatible
              ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
              : "border-[var(--grid-line)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
          }`}
        >
          {onlyCompatible ? "Tüm Modelleri Göster" : "Sadece Kaldırdıklarımı Göster"}
        </button>
      </div>

      {/* Anlık Eşleştirme Listesi */}
      <div className="divide-y divide-[var(--grid-line)]">
        {visibleModels.map(({ model, minVram, minRam, fit }) => {
          const isCopied = copiedSlug === model.slug;
          const statusMeta =
            fit === "smooth"
              ? {
                  label: "Akıcı Çalışır",
                  dotClass: "bg-emerald-500",
                  pillClass:
                    "border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
                }
              : fit === "borderline"
                ? {
                    label: "Çalışır / Sınırda",
                    dotClass: "bg-amber-500",
                    pillClass:
                      "border-amber-600/35 bg-amber-500/10 text-amber-700 dark:text-amber-400",
                  }
                : {
                    label: "Donanım Yetersiz",
                    dotClass: "bg-rose-500",
                    pillClass:
                      "border-rose-600/35 bg-rose-500/10 text-rose-700 dark:text-rose-400",
                  };

          const ramWarning = fit !== "insufficient" && selectedRam < minRam;

          return (
            <div
              key={model.slug}
              className={`grid grid-cols-1 items-center gap-4 px-6 py-4 transition-colors sm:px-8 lg:grid-cols-12 ${
                fit === "insufficient"
                  ? "bg-[var(--bg-surface)]/45 opacity-80"
                  : "hover:bg-[var(--bg-hover)]"
              }`}
            >
              {/* Sol 4 Sütun: Durum + Model Adı + Parametre */}
              <div className="min-w-0 lg:col-span-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${statusMeta.pillClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                    {statusMeta.label}
                  </span>

                  {model.parametersLabel && (
                    <span className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-primary)]">
                      {model.parametersLabel}
                    </span>
                  )}
                </div>

                <div className="mt-1.5 flex items-baseline gap-2">
                  <Link
                    href={`/dizin/${model.slug}`}
                    className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                  >
                    {model.name}
                  </Link>
                  <span className="truncate font-mono text-[10.5px] text-[var(--text-muted)]">
                    {model.maker}
                  </span>
                </div>
              </div>

              {/* Orta 3 Sütun: Min VRAM + RAM + Türkçe Puanı */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-[11px] lg:col-span-3">
                <div>
                  <span className="block text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
                    MİN VRAM
                  </span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {minVram} GB
                  </span>
                  <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">
                    ({minRam} GB RAM)
                  </span>
                </div>

                <div>
                  <span className="block text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
                    TÜRKÇE
                  </span>
                  <span className="font-bold text-[var(--accent)]">
                    {model.turkishScore.toFixed(1)}/10
                  </span>
                </div>

                {ramWarning && (
                  <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400">
                    * {minRam} GB RAM önerilir
                  </span>
                )}
              </div>

              {/* Sağ 5 Sütun: Tek Tıkla Kopyalanan Ollama Komutu + HF İndir + Detay */}
              <div className="flex flex-wrap items-center gap-2 lg:col-span-5 lg:justify-end">
                {model.ollamaCmd && (
                  <button
                    type="button"
                    onClick={() => handleCopyCommand(model.slug, model.ollamaCmd!)}
                    title="Ollama terminal komutunu kopyala"
                    className={`inline-flex max-w-full items-center gap-2 border px-2.5 py-1.5 font-mono text-[11px] transition-colors cursor-pointer ${
                      isCopied
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-[var(--grid-line-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]"
                    }`}
                  >
                    <Terminal className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                    <code className="truncate">{model.ollamaCmd}</code>
                    {isCopied ? (
                      <Check className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Copy className="h-3 w-3 shrink-0 opacity-70" />
                    )}
                  </button>
                )}

                {model.hfDownloadUrl && (
                  <a
                    href={model.hfDownloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                  >
                    <Download className="h-3 w-3" />
                    <span>HF İndir ↗</span>
                  </a>
                )}

                <Link
                  href={`/dizin/${model.slug}`}
                  className="inline-flex items-center gap-1 px-2 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent)] hover:underline"
                >
                  <span>Detay</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
