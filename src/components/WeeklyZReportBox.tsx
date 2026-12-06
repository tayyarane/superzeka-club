"use client";

import { useState } from "react";
import { Check, Info, Loader2, Mail } from "lucide-react";
import {
  BRAND_AGENT_COUNT_LABEL,
  BRAND_SOURCE_COUNT_LABEL,
} from "@/lib/brand-constants";

const STORAGE_JOINED_KEY = "superzeka-z-raporu-joined";

interface WeeklyZReportBoxProps {
  source: string;
  variant?: "home" | "article";
}

type SubmitState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "success"; message: string }
  | { kind: "duplicate"; message: string }
  | { kind: "error"; message: string };

export function WeeklyZReportBox({
  source,
  variant = "home",
}: WeeklyZReportBoxProps) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<SubmitState>({ kind: "idle" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned || state.kind === "loading") return;

    setState({ kind: "loading" });

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleaned, source }),
      });

      const data = (await res.json()) as {
        status?: "success" | "duplicate" | "fallback" | "error";
        message?: string;
      };

      if (data.status === "duplicate" || res.status === 409) {
        try {
          localStorage.setItem(STORAGE_JOINED_KEY, "1");
        } catch {
          // ignore storage errors
        }
        setState({
          kind: "duplicate",
          message:
            data.message ?? "Bu e-posta zaten Haftalık Z Raporu listesinde.",
        });
        return;
      }

      if (res.ok) {
        try {
          localStorage.setItem(STORAGE_JOINED_KEY, "1");
        } catch {
          // ignore storage errors
        }
        setState({
          kind: "success",
          message:
            data.message ??
            "Listeye eklendin! Haftalık Z Raporu her Pazar sabahı gelen kutunda.",
        });
        setEmail("");
        return;
      }

      setState({
        kind: "error",
        message: data.message ?? "Lütfen geçerli bir e-posta adresi gir.",
      });
    } catch {
      setState({
        kind: "error",
        message: "Bağlantı hatası oluştu. Lütfen tekrar dene.",
      });
    }
  };

  const containerClass =
    variant === "article"
      ? "border-t border-[var(--grid-line)] bg-[var(--bg-surface)] px-5 py-7 sm:px-8"
      : "border-t border-[var(--grid-line)] bg-[var(--bg-surface)] px-5 py-8 sm:px-8 lg:px-10";

  return (
    <section aria-label="Haftalık Z Raporu bülten kutusu" className={containerClass}>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
        <div className="max-w-xl">
          <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <Mail className="h-3.5 w-3.5" />
            <span>HAFTALIK Z RAPORU • ÜCRETSİZ BÜLTEN</span>
          </div>
          <h3 className="mt-2 font-display text-xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-2xl">
            Haftada 1 kez, sadece gürültüsüz 5 gelişme.
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            E-postanı bırak, {BRAND_SOURCE_COUNT_LABEL} senin yerine {BRAND_AGENT_COUNT_LABEL}{" "}
            tarafından taransın. Spam yok, tek tıkla abonelikten çıkabilirsin.
          </p>
        </div>

        <div className="w-full shrink-0 lg:w-auto">
          {state.kind === "success" ? (
            <div className="inline-flex items-center gap-2 border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Check className="h-4 w-4 shrink-0" />
              <span>{state.message}</span>
            </div>
          ) : state.kind === "duplicate" ? (
            <div className="inline-flex items-center gap-2 border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-4 py-3 font-mono text-xs font-semibold text-[var(--accent)]">
              <Info className="h-4 w-4 shrink-0" />
              <span>{state.message}</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex w-full items-stretch sm:w-auto">
              <label htmlFor={`z-report-${source}`} className="sr-only">
                E-posta adresin
              </label>
              <input
                id={`z-report-${source}`}
                type="email"
                required
                disabled={state.kind === "loading"}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (state.kind === "error") setState({ kind: "idle" });
                }}
                placeholder="e-posta@adresin.com"
                className="w-full min-w-0 border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none sm:w-72"
              />
              <button
                type="submit"
                disabled={state.kind === "loading"}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 border border-l-0 border-[var(--text-primary)] bg-[var(--text-primary)] px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--bg-canvas)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-60"
              >
                {state.kind === "loading" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  "KATIL"
                )}
              </button>
            </form>
          )}

          {state.kind === "error" && (
            <p className="mt-1.5 font-mono text-[11px] text-red-600 dark:text-red-400">
              {state.message}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
