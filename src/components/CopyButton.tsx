"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  size?: "sm" | "md";
  variant?: "solid" | "subtle";
  className?: string;
}

export function CopyButton({
  text,
  label = "Kopyala",
  copiedLabel = "Kopyalandı",
  size = "sm",
  variant = "subtle",
  className = "",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const sizeClasses =
    size === "sm" ? "px-3 py-1.5 text-[11px] gap-1.5" : "px-4 py-2 text-xs gap-2";

  const variantClasses = copied
    ? "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40"
    : variant === "solid"
      ? "bg-[var(--text-primary)] text-[var(--bg-canvas)] border-[var(--text-primary)] hover:bg-[var(--accent)] hover:border-[var(--accent)] hover:text-white"
      : "bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--grid-line)] hover:border-[var(--accent)] hover:text-[var(--accent)]";

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center justify-center rounded-[2px] border font-mono font-semibold uppercase tracking-wider transition-all duration-150 cursor-pointer active:scale-[0.97] ${sizeClasses} ${variantClasses} ${className}`}
      aria-label={copied ? copiedLabel : label}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}
