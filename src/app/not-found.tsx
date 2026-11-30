import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-28 text-center">
      <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent)]">
        404 • Sayfa Bulunamadı
      </span>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
        Bu Sayfa Henüz Ajan Tarafından Derlenmedi.
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
        Aradığın haber, atölye veya araç taşınmış olabilir. Ana sayfadaki Bento özetinden devam
        edebilirsin.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--text-primary)] px-4 py-2.5 text-xs font-semibold text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Ana Sayfaya Dön</span>
      </Link>
    </div>
  );
}
