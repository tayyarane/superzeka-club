"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Sliders, Terminal } from "lucide-react";
import { promptLabScenarios } from "@/data/editorial";
import { CopyButton } from "@/components/CopyButton";

export function PromptLab() {
  const [scenarioId, setScenarioId] = useState<string>(promptLabScenarios[0].id);
  const scenario =
    promptLabScenarios.find((s) => s.id === scenarioId) ?? promptLabScenarios[0];

  const [selectedParam, setSelectedParam] = useState<string>(scenario.paramOptions[0]);
  const [selectedTone, setSelectedTone] = useState<string>(scenario.toneOptions[0]);

  const handleSelectScenario = (id: string) => {
    const next = promptLabScenarios.find((s) => s.id === id);
    if (!next) return;
    setScenarioId(next.id);
    setSelectedParam(next.paramOptions[0]);
    setSelectedTone(next.toneOptions[0]);
  };

  const generatedPrompt = scenario.buildPrompt(selectedParam, selectedTone);
  const estimatedTokens = Math.round(generatedPrompt.length / 4.2);

  return (
    <section className="border-b border-[var(--grid-line)]">
      {/* Bölüm Başlık Bandı */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            03 / CANLI PROMPT LABORATUVARI
          </span>
          <span className="hidden sm:inline font-mono text-[11px] text-[var(--text-muted)]">
            — Senaryo seç, parametre ayarla, anında kopyala
          </span>
        </div>

        <Link
          href="/kulup"
          className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
        >
          <span>Kulüp Prompt Arşivi</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* 12 Sütunlu Etkileşimli Laboratuvar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[var(--grid-line)]">
        {/* Sol 5 Sütun: Donanım Tarzı Senaryo & Parametre Konsolu */}
        <div className="flex flex-col justify-between divide-y divide-[var(--grid-line)] lg:col-span-5">
          {/* Senaryo Listesi */}
          <div className="p-5 sm:p-7">
            <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
              <Sliders className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>1. Hazır Senaryo Seç</span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
              {promptLabScenarios.map((item) => {
                const active = item.id === scenario.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectScenario(item.id)}
                    className={`relative flex items-center justify-between border px-4 py-3 text-left transition-colors cursor-pointer ${
                      active
                        ? "border-[var(--text-primary)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                        : "border-[var(--grid-line)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="promptLabIndicator"
                        transition={{ type: "spring", stiffness: 520, damping: 38 }}
                        className="absolute bottom-0 left-0 top-0 w-[3px] bg-[var(--accent)]"
                      />
                    )}
                    <div className="flex items-center gap-3">
                      <span
                        className={`font-mono text-[10px] font-semibold ${
                          active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                        }`}
                      >
                        {item.code}
                      </span>
                      <span className="font-display text-sm font-bold tracking-tight">
                        {item.label}
                      </span>
                    </div>
                    <span
                      className={`h-1.5 w-1.5 rounded-full transition-colors ${
                        active ? "bg-[var(--accent)]" : "bg-[var(--grid-line-strong)]"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Canlı Parametre Modülatörleri */}
          <div className="p-5 sm:p-7 space-y-5 bg-[var(--bg-surface)]/55">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                2. {scenario.paramLabel}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {scenario.paramOptions.map((opt) => {
                  const active = selectedParam === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSelectedParam(opt)}
                      className={`border px-3 py-1.5 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                          : "border-[var(--grid-line)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                3. {scenario.toneLabel}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {scenario.toneOptions.map((opt) => {
                  const active = selectedTone === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSelectedTone(opt)}
                      className={`border px-3 py-1.5 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                          : "border-[var(--grid-line)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Sağ 7 Sütun: Canlı Çıktı Terminali (Obsidian Hardware Surface) */}
        <div className="flex flex-col justify-between bg-[#0B0B0E] text-[#F4F3EF] lg:col-span-7 bg-swiss-dots">
          {/* Terminal Üst Barı */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#070709]/90 px-5 py-3.5 sm:px-7">
            <div className="flex items-center gap-2.5">
              <Terminal className="h-4 w-4 text-[#FF4500]" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-200">
                {scenario.code} • {scenario.label}
              </span>
            </div>

            <CopyButton
              text={generatedPrompt}
              label="Promptu Kopyala"
              copiedLabel="Kopyalandı ✓"
              size="md"
              className="!bg-[#FF4500] !border-[#FF4500] !text-white hover:!bg-[#ff5b1f]"
            />
          </div>

          {/* Senaryo Açıklaması + Canlı Prompt Gövdesi */}
          <div className="flex-1 p-5 sm:p-8">
            <p className="font-mono text-[11px] text-zinc-400">
              {"// "}
              {scenario.subtitle}
            </p>

            <AnimatePresence mode="wait">
              <motion.div
                key={`${scenario.id}-${selectedParam}-${selectedTone}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="mt-5 border border-white/12 bg-[#070709]/92 p-5 sm:p-6"
              >
                <pre className="whitespace-pre-wrap font-mono text-[12.5px] sm:text-[13px] leading-[1.78] text-zinc-100">
                  {generatedPrompt}
                </pre>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Terminal Alt Telemetri Çubuğu */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#070709]/90 px-5 py-3 sm:px-7 font-mono text-[10.5px] text-zinc-400">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                ÖNERİLEN: <strong className="text-zinc-200">{scenario.recommendedModel}</strong>
              </span>
              <span className="text-zinc-600">|</span>
              <span>~{estimatedTokens} TOKEN</span>
            </div>
            <span className="text-[#FF4500]">CANLI OLUŞTURULDU</span>
          </div>
        </div>
      </div>
    </section>
  );
}
