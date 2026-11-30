"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, Sparkles, X } from "lucide-react";

interface JoinClubModalProps {
  open: boolean;
  onClose: () => void;
}

export function JoinClubModal({ open, onClose }: JoinClubModalProps) {
  const [email, setEmail] = useState("");
  const [interest, setInterest] = useState<"gunluk" | "uretici" | "teknik">("gunluk");
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
  };

  const resetAndClose = () => {
    setSubmitted(false);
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

        {submitted ? (
          <div className="py-4 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--accent)]" />
            <p className="mt-4 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--accent)]">
              Üyelik Kaydı Alındı
            </p>
            <h3 className="mt-2 font-display text-2xl font-bold tracking-tight">
              SüperZeka.club&apos;a Hoş Geldin
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">{email}</strong> adresini haftalık
              editoryal özete ekledik.
            </p>
            <button
              type="button"
              onClick={resetAndClose}
              className="mt-6 w-full rounded-[2px] bg-[var(--text-primary)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
            >
              Okumaya Dön
            </button>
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
                      onClick={() => setInterest(item.id as "gunluk" | "uretici" | "teknik")}
                      className={`py-2 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer ${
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
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ornek@superzeka.club"
                  className="w-full rounded-[2px] border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-[2px] bg-[var(--text-primary)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
              >
                <span>Kulübe Ücretsiz Katıl</span>
                <ArrowRight className="h-4 w-4" />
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
