"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Loader2 } from "lucide-react";

const STORAGE_JOINED_KEY = "superzeka-z-raporu-joined";

type SubmitState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; message: string }
  | { kind: "error"; message: string };

export function FooterNewsletterStrip() {
  const pathname = usePathname();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<SubmitState>({ kind: "idle" });
  const [highlighted, setHighlighted] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const focusStrip = () => {
      setHighlighted(true);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 280);
      window.setTimeout(() => {
        setHighlighted(false);
      }, 1800);
    };

    const onCustomFocus = () => focusStrip();
    window.addEventListener("superzeka:focus-newsletter", onCustomFocus);

    if (window.location.hash === "#haftalik-z-raporu") {
      focusStrip();
    }

    return () => {
      window.removeEventListener("superzeka:focus-newsletter", onCustomFocus);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned || state.kind === "loading") return;

    setState({ kind: "loading" });

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleaned, source: "footer_kulup" }),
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
        message: data.message ?? "Lütfen geçerli bir e-posta adresi gir.",
      });
    } catch {
      setState({
        kind: "error",
        message: "Bağlantı hatası oluştu. Lütfen tekrar dene.",
      });
    }
  };

  // Ana sayfada (/) LivingHome zaten WeeklyZReportBox gösterdiği için çift bülten kutusunu gizle
  if (pathname === "/") {
    return null;
  }

  return (
    <section
      id="haftalik-z-raporu"
      aria-label="Haftalık Z Raporu bülteni"
      className={`border-b border-[var(--grid-line)] px-6 py-5 sm:px-8 transition-colors duration-300 ${
        highlighted
          ? "bg-[var(--accent-soft)] ring-1 ring-inset ring-[var(--accent)]"
          : "bg-[var(--bg-surface)]"
      }`}
    >
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
            <span className="h-1.5 w-1.5 bg-[var(--accent)]" />
            <span>HAFTALIK Z RAPORU • ÜCRETSİZ BÜLTEN</span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-primary)]">
            Haftada 1 kez, sadece gürültüsüz 5 gelişme. E-postanı bırak, geri kalanını ajanlar
            tarasın.
          </p>
        </div>

        <div className="shrink-0">
          {state.kind === "done" ? (
            <div className="inline-flex items-center gap-2 border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Check className="h-4 w-4 shrink-0" />
              <span>{state.message}</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex w-full items-stretch sm:w-auto">
              <label htmlFor="footer-newsletter-email" className="sr-only">
                E-posta adresin
              </label>
              <input
                ref={inputRef}
                id="footer-newsletter-email"
                type="email"
                required
                disabled={state.kind === "loading"}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (state.kind === "error") setState({ kind: "idle" });
                }}
                placeholder="e-posta@adresin.com"
                className="w-full min-w-0 border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none sm:w-72"
              />
              <button
                type="submit"
                disabled={state.kind === "loading"}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 border border-l-0 border-[var(--text-primary)] bg-[var(--text-primary)] px-5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--bg-canvas)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-60"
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
