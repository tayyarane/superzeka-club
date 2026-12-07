"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Building2, CheckCircle2, Loader2, Send } from "lucide-react";

const CORPORATE_TOPIC = "Kurumsal AI Atölyesi & Danışmanlık";

const CORPORATE_MESSAGE_TEMPLATE = `Merhaba SüperZeka.club ekibi,

Şirketimiz için Kurumsal AI Atölyesi & Danışmanlık programınız hakkında bilgi ve teklif almak istiyoruz.

- Ekip büyüklüğü: [Örn. 15–30 kişi]
- Odak departmanlar: [Örn. Yazılım, Ürün, Pazarlama, Operasyon]
- Tercih edilen format / tarih: [Online / Yerinde]`;

const TOPICS = [
  CORPORATE_TOPIC,
  "Sponsorluk & Marka İş Birliği",
  "Haber İhbarı & Kaynak Önerisi",
  "Düzeltme Talebi",
  "Genel İletişim",
] as const;

type FormState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string };

export function ContactForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<string>(TOPICS[1]);
  const [message, setMessage] = useState("");
  const [isCorporatePrefill, setIsCorporatePrefill] = useState(false);
  const [state, setState] = useState<FormState>({ kind: "idle" });

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const konu = (params.get("konu") ?? "").trim().toLowerCase();
      if (konu === "kurumsal-ai-atolyesi" || konu.includes("kurumsal")) {
        setTopic(CORPORATE_TOPIC);
        setIsCorporatePrefill(true);
        setMessage((prev) => (prev.trim().length === 0 ? CORPORATE_MESSAGE_TEMPLATE : prev));
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state.kind === "loading") return;

    setState({ kind: "loading" });

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, topic, message }),
      });

      const data = (await res.json()) as { status?: string; message?: string };

      if (res.ok) {
        setState({
          kind: "success",
          message:
            data.message ??
            "Mesajınız ulaştı. Yayın ekibimiz en kısa sürede dönüş yapacaktır.",
        });
        setName("");
        setEmail("");
        setMessage("");
        return;
      }

      setState({
        kind: "error",
        message: data.message ?? "Mesaj gönderilemedi. Lütfen alanları kontrol edin.",
      });
    } catch {
      setState({
        kind: "error",
        message:
          "Bağlantı hatası oluştu. Doğrudan iletisim@superzeka.club adresine yazabilirsiniz.",
      });
    }
  };

  if (state.kind === "success") {
    return (
      <div className="border border-emerald-500/35 bg-emerald-500/10 p-6 sm:p-8 animate-content-fade">
        <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em]">
            Mesaj İletildi
          </span>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-[var(--text-primary)]">
          {state.message}
        </p>
        <button
          type="button"
          onClick={() => setState({ kind: "idle" })}
          className="mt-5 border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)] hover:border-[var(--text-primary)] transition-colors cursor-pointer"
        >
          Yeni Mesaj Gönder
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {isCorporatePrefill && (
        <div className="flex items-start gap-2.5 border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-3 text-xs text-[var(--text-primary)]">
          <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
          <span>
            <strong>Kurumsal AI Atölyesi &amp; Danışmanlık</strong> talebi otomatik seçildi.
            Ekip büyüklüğü ve odak alanlarınızı doldurarak doğrudan gönderebilirsiniz.
          </span>
        </div>
      )}

      {state.kind === "error" && (
        <div className="flex items-start gap-2.5 border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{state.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="contact-name"
            className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]"
          >
            Ad Soyad / Kurum
          </label>
          <input
            id="contact-name"
            type="text"
            required
            disabled={state.kind === "loading"}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Adınız Soyadınız"
            className="w-full border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
          />
        </div>

        <div>
          <label
            htmlFor="contact-email"
            className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]"
          >
            E-Posta
          </label>
          <input
            id="contact-email"
            type="email"
            required
            disabled={state.kind === "loading"}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ad@kurum.com"
            className="w-full border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="contact-topic"
          className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]"
        >
          Konu
        </label>
        <select
          id="contact-topic"
          disabled={state.kind === "loading"}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className="w-full border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
        >
          {TOPICS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="contact-message"
          className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]"
        >
          Mesajınız
        </label>
        <textarea
          id="contact-message"
          rows={5}
          required
          minLength={10}
          disabled={state.kind === "loading"}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Sponsorluk kapsamı, iş birliği fikriniz veya iletmek istediğiniz not..."
          className="w-full resize-y border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
        />
      </div>

      <button
        type="submit"
        disabled={state.kind === "loading"}
        className="inline-flex items-center justify-center gap-2 border border-[var(--text-primary)] bg-[var(--text-primary)] px-6 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--bg-canvas)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer disabled:opacity-60"
      >
        {state.kind === "loading" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Gönderiliyor...</span>
          </>
        ) : (
          <>
            <Send className="h-3.5 w-3.5" />
            <span>Mesajı Gönder</span>
          </>
        )}
      </button>
    </form>
  );
}
