"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";

interface JoinClubModalProps {
  open: boolean;
  onClose: () => void;
}

type SubmitState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "success"; message: string }
  | { kind: "duplicate"; message: string }
  | { kind: "error"; message: string };

export function JoinClubModal({ open, onClose }: JoinClubModalProps) {
  const [email, setEmail] = useState("");
  const [interest, setInterest] = useState<"gunluk" | "uretici" | "teknik">("gunluk");
  const [status, setStatus] = useState<SubmitState>({ kind: "idle" });

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned || status.kind === "loading") return;

    setStatus({ kind: "loading" });

    try {
      const response = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleaned,
          preference: interest,
        }),
      });

      const payload = (await response.json()) as {
        status?: "success" | "duplicate" | "fallback" | "error";
        message?: string;
      };

      if (payload.status === "duplicate" || response.status === 409) {
        setStatus({
          kind: "duplicate",
          message:
            payload.message ??
            "Bu e-posta adresi zaten SüperZeka.club bülteninde kayıtlı.",
        });
        return;
      }

      if (response.ok && (payload.status === "success" || payload.status === "fallback")) {
        setStatus({
          kind: "success",
          message:
            payload.message ??
            "Kaydın başarıyla tamamlandı! Haftalık özet Pazar sabahı gelen kutunda.",
        });
        return;
      }

      setStatus({
        kind: "error",
        message:
          payload.message ?? "Kayıt tamamlanamadı. Lütfen e-posta adresini kontrol edip tekrar dene.",
      });
    } catch {
      setStatus({
        kind: "error",
        message: "Bağlantı hatası oluştu. Lütfen internetini kontrol edip tekrar dene.",
      });
    }
  };

  const resetAndClose = () => {
    setStatus({ kind: "idle" });
    setEmail("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
      onClick={resetAndClose}
    >
      <div
        className="relative w-full max-w-md border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-2xl animate-content-fade"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={resetAndClose}
          className="absolute right-4 top-4 p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          aria-label="Kapat"
        >
          <X className="h-4 w-4" />
        </button>

        {status.kind === "success" ? (
          <div className="py-4 text-center animate-content-fade">
            <div className="mx-auto flex h-12 w-12 items-center justify-center border border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <p className="mt-4 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400">
              Üyelik Onaylandı
            </p>
            <h3 className="mt-2 font-display text-2xl font-bold tracking-tight">
              SüperZeka.club&apos;a Hoş Geldin
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">{email}</strong> adresini kaydettik.{" "}
              {status.message}
            </p>
            <button
              type="button"
              onClick={resetAndClose}
              className="mt-6 w-full rounded-[2px] bg-[var(--text-primary)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
            >
              Okumaya Dön
            </button>
          </div>
        ) : status.kind === "duplicate" ? (
          <div className="py-4 text-center animate-content-fade">
            <div className="mx-auto flex h-12 w-12 items-center justify-center border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]">
              <Info className="h-6 w-6" />
            </div>
            <p className="mt-4 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              Zaten Kulüptesin
            </p>
            <h3 className="mt-2 font-display text-2xl font-bold tracking-tight">
              Bu E-Posta Zaten Kayıtlı
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">{email}</strong> için daha önce kayıt
              oluşturulmuş. {status.message}
            </p>
            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setStatus({ kind: "idle" });
                  setEmail("");
                }}
                className="rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Başka Adres Gir
              </button>
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-[2px] bg-[var(--text-primary)] px-3 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
              >
                Tamam
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Ücretsiz Editoryal Kulüp</span>
            </div>

            <h3 className="mt-2.5 font-display text-2xl font-bold tracking-tight">
              Haftanın AI Özeti, Sıfır Gürültü.
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Her Pazar sabahı: 1 büyük manşet, 1 pratik hayat taktiği, 1 çalışan Türkçe prompt
              ve kulüpten seçme mini projeler.
            </p>

            {status.kind === "error" && (
              <div className="mt-4 flex items-start gap-2.5 border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{status.message}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)] mb-2">
                  Tercih Ettiğin Derinlik
                </label>
                <div className="grid grid-cols-3 border border-[var(--grid-line)] divide-x divide-[var(--grid-line)]">
                  {[
                    { id: "gunluk", label: "Herkes İçin" },
                    { id: "uretici", label: "Genç Üretici" },
                    { id: "teknik", label: "Derin Teknik" },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={status.kind === "loading"}
                      onClick={() => setInterest(item.id as "gunluk" | "uretici" | "teknik")}
                      className={`py-2 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                        interest === item.id
                          ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                          : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="club-email"
                  className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)] mb-1.5"
                >
                  E-Posta Adresin
                </label>
                <input
                  id="club-email"
                  type="email"
                  required
                  disabled={status.kind === "loading"}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (status.kind === "error") setStatus({ kind: "idle" });
                  }}
                  placeholder="ornek@superzeka.club"
                  className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
                />
              </div>

              <button
                type="submit"
                disabled={status.kind === "loading"}
                className="flex w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-70"
              >
                {status.kind === "loading" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Kaydediliyor...</span>
                  </>
                ) : (
                  <>
                    <span>Kulübe Ücretsiz Katıl</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-4 text-center font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              4.800+ OKUR VE ÜRETİCİ • SPAM YOK
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
