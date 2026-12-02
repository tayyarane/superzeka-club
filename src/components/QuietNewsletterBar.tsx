"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, X } from "lucide-react";

const STORAGE_JOINED_KEY = "superzeka-z-raporu-joined";

interface QuietNewsletterBarProps {
  visible: boolean;
  source?: string;
}

type SubmitState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; message: string }
  | { kind: "error"; message: string };

export function QuietNewsletterBar({
  visible,
  source = "seamless_bar",
}: QuietNewsletterBarProps) {
  const [email, setEmail] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const [alreadyJoined, setAlreadyJoined] = useState(false);
  const [footerInView, setFooterInView] = useState(false);
  const [state, setState] = useState<SubmitState>({ kind: "idle" });

  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_JOINED_KEY) === "1") {
        setAlreadyJoined(true);
      }
    } catch {
      // ignore storage errors
    }

    const footerStrip = document.getElementById("haftalik-z-raporu");
    if (!footerStrip) return;

    const observer = new IntersectionObserver(
      (entries) => {
        setFooterInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.05 }
    );

    observer.observe(footerStrip);
    return () => observer.disconnect();
  }, []);

  if (!visible || dismissed || alreadyJoined || footerInView) return null;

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

      if (res.ok || data.status === "duplicate" || res.status === 409) {
        try {
          localStorage.setItem(STORAGE_JOINED_KEY, "1");
        } catch {
          // ignore storage errors
        }
        setState({
          kind: "done",
          message:
            data.message ??
            "Listeye eklendin! Haftalık Z Raporu gelen kutuna ulaşacak.",
        });
        setEmail("");
        return;
      }

      setState({
        kind: "error",
        message: data.message ?? "Geçerli bir e-posta adresi gir.",
      });
    } catch {
      setState({
        kind: "error",
        message: "Bağlantı hatası. Tekrar dene.",
      });
    }
  };

  return (
    <aside
      aria-label="Haftalık Z Raporu bülten kaydı"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--grid-line-strong)] bg-[var(--bg-canvas)]/96 backdrop-blur-md animate-content-fade"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 border-x border-[var(--grid-line)] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="h-2 w-2 shrink-0 bg-[var(--accent)]" />
          <p className="text-xs leading-snug text-[var(--text-secondary)] sm:text-[12.5px]">
            <span className="mr-2 hidden font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)] lg:inline">
              HAFTALIK Z RAPORU
            </span>
            Haftada 1 kez, sadece gürültüsüz 5 gelişme. E-postanı bırak, geri kalanını ajanlar
            tarasın.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {state.kind === "done" ? (
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>{state.message}</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex w-full items-stretch sm:w-auto">
              <label htmlFor="quiet-newsletter-email" className="sr-only">
                E-posta adresin
              </label>
              <input
                id="quiet-newsletter-email"
                type="email"
                required
                disabled={state.kind === "loading"}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (state.kind === "error") setState({ kind: "idle" });
                }}
                placeholder="e-posta@adresin.com"
                className="w-full min-w-0 border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none sm:w-56"
              />
              <button
                type="submit"
                disabled={state.kind === "loading"}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 border border-l-0 border-[var(--text-primary)] bg-[var(--text-primary)] px-4 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--bg-canvas)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-60"
              >
                {state.kind === "loading" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  "KATIL"
                )}
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="flex h-7 w-7 shrink-0 items-center justify-center border border-transparent text-[var(--text-muted)] hover:border-[var(--grid-line)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            aria-label="Bülten çubuğunu kapat"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {state.kind === "error" && (
        <div className="mx-auto max-w-7xl border-x border-t border-[var(--grid-line)] bg-red-500/8 px-4 py-1 font-mono text-[10.5px] text-red-600 dark:text-red-400 sm:px-6">
          {state.message}
        </div>
      )}
    </aside>
  );
}
