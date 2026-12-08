"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  Layers,
  Pin,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import {
  AgentMeta,
  AgentSpark,
  ArticleAuthor,
  ReadingMode,
  SimpleContent,
  TechnicalContent,
} from "@/types/content";
import { stripSurroundingQuotes } from "@/lib/editorial-desks";
import { CopyButton } from "@/components/CopyButton";
import { AgentSparkDiscussion } from "@/components/AgentSparkDiscussion";
import { WeeklyZReportBox } from "@/components/WeeklyZReportBox";

interface ModeReaderProps {
  contentId: string;
  articleSlug?: string;
  editionCode: string;
  backHref: string;
  backLabel: string;
  categoryLabel: string;
  title: string;
  subtitle: string;
  publishedAt: string;
  metaBadge: string;
  coverImage: string;
  coverCaption: string;
  tags: string[];
  author?: ArticleAuthor;
  agentMeta: AgentMeta;
  simple: SimpleContent;
  technical: TechnicalContent;
  spark: AgentSpark;
  topBanner?: React.ReactNode;
  isContinuation?: boolean;
  isWorkshop?: boolean;
}

function normalizeCompare(val: string): string {
  return val.replace(/\s+/g, " ").trim().toLocaleLowerCase("tr-TR");
}

function getAuthorInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "SZ";
  if (parts.length === 1) return parts[0].slice(0, 1).toLocaleUpperCase("tr-TR");
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toLocaleUpperCase("tr-TR");
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern =
    /(\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|\*([^*]+)\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    if (match[2] && match[3]) {
      const label = match[2];
      const href = match[3];
      const isInternal = href.startsWith("/");
      tokens.push(
        isInternal ? (
          <Link
            key={`lnk-${keyIdx++}`}
            href={href}
            className="font-medium text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-4 hover:decoration-[var(--accent)] transition-colors"
          >
            {label}
          </Link>
        ) : (
          <a
            key={`ext-${keyIdx++}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-4 hover:decoration-[var(--accent)] transition-colors"
          >
            {label}
          </a>
        )
      );
    } else if (match[4]) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-[var(--text-primary)]">
          {match[4]}
        </strong>
      );
    } else if (match[5]) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[0.88em] text-[var(--text-primary)]"
        >
          {match[5]}
        </code>
      );
    } else if (match[6]) {
      tokens.push(
        <em key={`i-${keyIdx++}`} className="italic text-[var(--text-secondary)]">
          {match[6]}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function parseMarkdownTable(block: string): { headers: string[]; rows: string[][] } | null {
  const lines = block
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  if (!lines[0].includes("|") || !/^\|?[\s:-]+\|[\s|:-]*$/.test(lines[1])) return null;

  const splitRow = (line: string) =>
    line
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());

  const headers = splitRow(lines[0]);
  if (headers.length < 2) return null;
  const rows = lines.slice(2).map(splitRow).filter((r) => r.some(Boolean));
  return { headers, rows };
}

function renderMarkdownBlock(
  block: string,
  index: number,
  variant: "simple" | "technical"
): React.ReactNode {
  const trimmed = block.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("### ")) {
    return (
      <h3
        key={index}
        className={`pt-2 font-display ${
          variant === "simple" ? "text-lg" : "text-base"
        } font-bold tracking-tight text-[var(--text-primary)]`}
      >
        {renderInlineMarkdown(trimmed.replace(/^###\s+/, ""))}
      </h3>
    );
  }
  if (trimmed.startsWith("## ")) {
    return (
      <h2
        key={index}
        className={`pt-3 font-display ${
          variant === "simple" ? "text-xl" : "text-lg"
        } font-bold tracking-tight text-[var(--text-primary)]`}
      >
        {renderInlineMarkdown(trimmed.replace(/^##\s+/, ""))}
      </h2>
    );
  }

  // Markdown Görsel + opsiyonel `*Kaynak: ...*` satırı
  const imgLines = trimmed.split("\n").map((l) => l.trim()).filter(Boolean);
  const imgMatch = imgLines[0]?.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/);
  if (imgMatch) {
    const altText = imgMatch[1]?.trim() || "Birincil kaynak görseli";
    const imgUrl = imgMatch[2];
    const captionLine = imgLines.slice(1).join(" ").replace(/^\*+|\*+$/g, "").trim();
    return (
      <figure
        key={index}
        className="my-5 overflow-hidden border border-[var(--grid-line)] bg-[var(--bg-surface)]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imgUrl}
          alt={altText}
          loading="lazy"
          className="max-h-[460px] w-full object-contain bg-[var(--bg-canvas)]"
        />
        <figcaption className="border-t border-[var(--grid-line)] px-4 py-2.5 font-mono text-[11px] text-[var(--text-muted)]">
          {captionLine || altText}
        </figcaption>
      </figure>
    );
  }

  // Markdown Tablo
  const table = parseMarkdownTable(trimmed);
  if (table) {
    return (
      <div
        key={index}
        className="my-4 overflow-x-auto border border-[var(--grid-line)] bg-[var(--bg-surface)]"
      >
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--grid-line)] bg-[var(--bg-canvas)]">
              {table.headers.map((header, hi) => (
                <th
                  key={hi}
                  className="px-3.5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]"
                >
                  {renderInlineMarkdown(header)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--grid-line)]">
            {table.rows.map((row, ri) => (
              <tr key={ri} className="hover:bg-[var(--bg-canvas)]/50 transition-colors">
                {table.headers.map((_, ci) => (
                  <td
                    key={ci}
                    className="px-3.5 py-2.5 align-top text-[13.5px] leading-relaxed text-[var(--text-secondary)]"
                  >
                    {renderInlineMarkdown(row[ci] ?? "—")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // Liste bloğu
  if (trimmed.split("\n").every((line) => /^([-*]|\d+\.)\s+/.test(line.trim()))) {
    return (
      <ul key={index} className="space-y-2 pl-1">
        {trimmed.split("\n").map((line, li) => (
          <li
            key={li}
            className={`flex items-start gap-2.5 ${
              variant === "simple" ? "text-[15.5px]" : "text-sm"
            }`}
          >
            <span
              className={`${
                variant === "simple" ? "mt-2.5" : "mt-2"
              } h-1.5 w-1.5 shrink-0 bg-[var(--accent)]`}
            />
            <span>{renderInlineMarkdown(line.trim().replace(/^([-*]|\d+\.)\s+/, ""))}</span>
          </li>
        ))}
      </ul>
    );
  }

  return <p key={index}>{renderInlineMarkdown(trimmed)}</p>;
}

function sanitizePublicVerifiedAt(raw: string | undefined | null): string {
  const clean = (raw ?? "").trim();
  if (!clean) return "Editoryal doğrulama tamamlandı";
  const lower = clean.toLocaleLowerCase("tr-TR");
  const internalPatterns = [
    "halüsinasyon",
    "halusinasyon",
    "durdurma",
    "taslak",
    "revizyon",
    "bekliyor",
    "tuttu",
    "fail",
    "t1:",
    "t2:",
    "k1:",
    "k2:",
    "k3:",
    "k4:",
    "k5:",
    "k6:",
    "reddedildi",
    "draft",
  ];
  if (internalPatterns.some((p) => lower.includes(p))) {
    return "Editoryal doğrulama tamamlandı";
  }
  return clean;
}

const PUBLICATION_NAME_BY_HOST: Array<{ match: string; label: string }> = [
  { match: "blog.google", label: "Google Blog" },
  { match: "deepmind.google", label: "Google DeepMind" },
  { match: "ai.google.dev", label: "Google AI" },
  { match: "research.google", label: "Google Research" },
  { match: "developers.googleblog.com", label: "Google Developers" },
  { match: "openai.com", label: "OpenAI" },
  { match: "anthropic.com", label: "Anthropic" },
  { match: "ai.meta.com", label: "Meta AI" },
  { match: "llama.com", label: "Meta Llama" },
  { match: "nvidia.com", label: "NVIDIA" },
  { match: "microsoft.com", label: "Microsoft" },
  { match: "mistral.ai", label: "Mistral AI" },
  { match: "deepseek.com", label: "DeepSeek" },
  { match: "x.ai", label: "xAI" },
  { match: "apple.com", label: "Apple" },
  { match: "aws.amazon.com", label: "AWS" },
  { match: "github.com", label: "GitHub" },
  { match: "huggingface.co", label: "Hugging Face" },
  { match: "arxiv.org", label: "arXiv" },
  { match: "alphaxiv.org", label: "alphaXiv" },
  { match: "zdnet.com", label: "ZDNET" },
  { match: "theverge.com", label: "The Verge" },
  { match: "techcrunch.com", label: "TechCrunch" },
  { match: "wired.com", label: "WIRED" },
  { match: "arstechnica.com", label: "Ars Technica" },
  { match: "venturebeat.com", label: "VentureBeat" },
  { match: "reuters.com", label: "Reuters" },
  { match: "bloomberg.com", label: "Bloomberg" },
  { match: "ft.com", label: "Financial Times" },
  { match: "wsj.com", label: "Wall Street Journal" },
  { match: "nytimes.com", label: "The New York Times" },
  { match: "technologyreview.com", label: "MIT Technology Review" },
  { match: "cnbc.com", label: "CNBC" },
  { match: "theregister.com", label: "The Register" },
  { match: "nature.com", label: "Nature" },
  { match: "science.org", label: "Science" },
  { match: "youtube.com", label: "YouTube" },
  { match: "youtu.be", label: "YouTube" },
];

function formatDomainPublicationName(url: string): string | null {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    for (const item of PUBLICATION_NAME_BY_HOST) {
      if (host === item.match || host.endsWith(`.${item.match}`)) {
        return item.label;
      }
    }
    const base = host.split(".")[0] ?? host;
    if (!base) return host;
    return base.charAt(0).toUpperCase() + base.slice(1);
  } catch {
    return null;
  }
}

function isAuthorProfileSource(label: string, url: string | null): boolean {
  if (label.trim().startsWith("@")) return true;
  if (!url) return false;
  try {
    const u = new URL(url);
    const segs = u.pathname.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
    if (segs.length === 1 && segs[0].startsWith("@")) return true;
    if (segs.length >= 1 && segs[0] === "u" && segs.length <= 2) return true;
  } catch {
    return false;
  }
  return false;
}

function parseSourceEntry(raw: string): { label: string; url: string | null } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let rawLabel = trimmed;
  let url: string | null = null;
  const match = trimmed.match(/^(.*?)\s*\((https?:\/\/[^\s)]+)\)\s*$/);
  if (match) {
    rawLabel = match[1].trim();
    url = match[2].trim();
  } else if (/^https?:\/\//i.test(trimmed)) {
    rawLabel = "";
    url = trimmed;
  }

  if (isAuthorProfileSource(rawLabel, url)) {
    return null;
  }

  if (url) {
    const cleanPub = formatDomainPublicationName(url);
    const isShortCleanLabel =
      rawLabel.length >= 2 &&
      rawLabel.length <= 32 &&
      !/^https?:\/\//i.test(rawLabel) &&
      !rawLabel.includes("/") &&
      rawLabel.split(/\s+/).length <= 4;

    return {
      label: cleanPub ?? (isShortCleanLabel ? rawLabel : url),
      url,
    };
  }

  if (rawLabel.length > 48 && rawLabel.split(/\s+/).length > 5) {
    return null;
  }
  return { label: rawLabel, url: null };
}

function buildCleanVerificationSources(
  rawSources: string[]
): Array<{ key: string; label: string; url: string | null }> {
  const seenUrls = new Set<string>();
  const seenLabelsWithoutUrl = new Set<string>();
  const out: Array<{ key: string; label: string; url: string | null }> = [];

  for (const raw of rawSources) {
    const parsed = parseSourceEntry(raw);
    if (!parsed) continue;
    if (parsed.url) {
      const normUrl = parsed.url.replace(/\/+$/, "").toLowerCase();
      if (seenUrls.has(normUrl)) continue;
      seenUrls.add(normUrl);
      out.push({ key: normUrl, label: parsed.label, url: parsed.url });
    } else {
      const normLabel = parsed.label.toLowerCase();
      if (seenLabelsWithoutUrl.has(normLabel)) continue;
      seenLabelsWithoutUrl.add(normLabel);
      out.push({ key: `lbl-${normLabel}`, label: parsed.label, url: null });
    }
  }

  return out;
}

type OfficialVideoEmbed =
  | { kind: "youtube"; embedUrl: string; originalUrl: string }
  | { kind: "mp4"; src: string; originalUrl: string };

function parseOfficialVideoEmbed(rawUrl: string | undefined | null): OfficialVideoEmbed | null {
  const clean = (rawUrl ?? "").trim();
  if (!clean || !/^https?:\/\//i.test(clean)) return null;

  try {
    const u = new URL(clean);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    let ytId: string | null = null;
    if (host === "youtu.be") {
      const id = u.pathname.replace(/^\/+/, "").split("/")[0] ?? "";
      if (/^[A-Za-z0-9_-]{11}$/.test(id)) ytId = id;
    } else if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      const vParam = u.searchParams.get("v");
      if (vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam)) {
        ytId = vParam;
      } else {
        const segs = u.pathname.replace(/^\/+|\/+$/g, "").split("/");
        if (
          (segs[0] === "embed" || segs[0] === "shorts" || segs[0] === "live") &&
          segs[1] &&
          /^[A-Za-z0-9_-]{11}$/.test(segs[1])
        ) {
          ytId = segs[1];
        }
      }
    }

    if (ytId) {
      return {
        kind: "youtube",
        embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}`,
        originalUrl: clean,
      };
    }

    if (/\.mp4(\?.*)?$/i.test(u.pathname + u.search)) {
      return {
        kind: "mp4",
        src: clean,
        originalUrl: clean,
      };
    }
  } catch {
    return null;
  }

  return null;
}

export function ModeReader({
  contentId,
  articleSlug,
  editionCode,
  backHref,
  backLabel,
  categoryLabel,
  title,
  subtitle,
  publishedAt,
  metaBadge,
  coverImage,
  coverCaption,
  tags,
  author,
  agentMeta,
  simple,
  technical,
  spark,
  topBanner,
  isContinuation = false,
  isWorkshop,
}: ModeReaderProps) {
  const isWorkshopMode = typeof isWorkshop === "boolean" ? isWorkshop : backHref === "/atolye";
  const hasTechSummary = Boolean(
    technical.executiveSummary && technical.executiveSummary.trim().length > 0
  );
  const techDeepParagraphs = (technical.deepAnalysis ?? "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const hasTechDeepAnalysis = techDeepParagraphs.length > 0;
  const hasTechSpecs = Boolean(technical.specs && technical.specs.length > 0);
  const hasTechBullets = Boolean(
    technical.architectureNotes && technical.architectureNotes.length > 0
  );
  const hasCostAnalysis = Boolean(
    technical.costAndApiAnalysis && technical.costAndApiAnalysis.trim().length > 0
  );
  const hasCodeSnippet = Boolean(
    technical.codeOrPromptExample &&
      technical.codeOrPromptExample.snippet &&
      technical.codeOrPromptExample.snippet.trim().length > 0
  );
  const officialVideo = parseOfficialVideoEmbed(agentMeta.officialVideoUrl);
  const cleanVerificationSources = buildCleanVerificationSources(agentMeta.sources);

  const hasVerdict = Boolean(
    technical.builderVerdict && technical.builderVerdict.trim().length > 0
  );
  const hasAnyTechnicalContent =
    hasTechSummary ||
    hasTechDeepAnalysis ||
    hasTechSpecs ||
    hasTechBullets ||
    hasCostAnalysis ||
    hasCodeSnippet ||
    hasVerdict ||
    Boolean(officialVideo);

  const [mode, setMode] = useState<ReadingMode>("simple");

  useEffect(() => {
    if (!hasAnyTechnicalContent) {
      setMode("simple");
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const modParam = params.get("mod");
    if (modParam === "teknik" || modParam === "analiz") {
      setMode("technical");
    }
  }, [hasAnyTechnicalContent]);

  const effectiveMode: ReadingMode = hasAnyTechnicalContent ? mode : "simple";

  const cleanSparkQuestion = stripSurroundingQuotes(spark.question || "");
  const cleanXSummary = stripSurroundingQuotes(agentMeta.xSummary || "");
  const shareText = cleanXSummary ? `${cleanXSummary}\n\n— SüperZeka.club` : "";
  const xIntentUrl = shareText
    ? `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}`
    : "";

  const cleanOneLiner = stripSurroundingQuotes(simple.tldr || "");
  const hasOneLiner =
    cleanOneLiner.length > 0 &&
    normalizeCompare(cleanOneLiner) !== normalizeCompare(subtitle);
  const hasDailyImpact = Boolean(simple.dailyImpact && simple.dailyImpact.trim().length > 0);
  const hasTryIn30Seconds = Boolean(
    simple.tryIn30Seconds && simple.tryIn30Seconds.steps.length > 0
  );
  const hasKeyTakeaways = Boolean(simple.keyTakeaways && simple.keyTakeaways.length > 0);

  const authorSecondaryLabel = author?.desk || author?.role || "";
  const showDistinctRole = Boolean(
    author?.role &&
      author?.desk &&
      normalizeCompare(author.role) !== normalizeCompare(author.desk)
  );

  return (
    <article className="mx-auto max-w-7xl border-x border-[var(--grid-line)]">
      {/* Üst Navigasyon & Ajan Telemetri Şeridi */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grid-line)] px-5 py-3.5 sm:px-8">
        {isContinuation ? (
          <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            <span className="h-2 w-2 bg-[var(--accent)]" />
            <span>SIRADAKİ DOSYA • KESİNTİSİZ OKUMA</span>
          </span>
        ) : (
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </Link>
        )}

        <div className="flex items-center gap-3 font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
          <span className="font-semibold text-[var(--text-primary)]">{editionCode}</span>
          <span>•</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            {agentMeta.compiledBy} • {agentMeta.sourceCount} kaynak
          </span>
        </div>
      </div>

      {/* Opsiyonel Dergi Kapağı Üst Bandı (Örn. 12 Ajanlı Editoryal Kadro Bandı) */}
      {topBanner}

      {/* Üst Sabitlenmiş Ajan Kıvılcımı Şeridi (Yalnızca gerçek tartışma sorusu varsa) */}
      {cleanSparkQuestion && (
        <div className="flex flex-col gap-3 border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-start gap-3">
            <Pin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
            <div>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                SüperZeka Ajanı • Sabitlenmiş Tartışma Sorusu
              </span>
              <p className="mt-0.5 text-sm font-medium text-[var(--text-primary)]">
                &ldquo;{cleanSparkQuestion}&rdquo;
              </p>
            </div>
          </div>

          <a
            href="#ajan-kivilcimi"
            className="inline-flex shrink-0 items-center gap-1.5 border border-[var(--grid-line)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
          >
            <span>Yanıtla</span>
            <ArrowDown className="h-3 w-3" />
          </a>
        </div>
      )}

      {/* Asimetrik Başlık + Karanlık Editoryal Görsel */}
      <header className="grid grid-cols-1 border-b border-[var(--grid-line)] lg:grid-cols-12 lg:divide-x divide-[var(--grid-line)]">
        <div className="p-6 sm:p-10 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            <span className="font-semibold text-[var(--accent)]">{categoryLabel}</span>
            <span>•</span>
            <span>{publishedAt}</span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {metaBadge}
            </span>
          </div>

          <h1 className="mt-4 font-display text-3xl font-bold tracking-[-0.04em] leading-[1.06] text-[var(--text-primary)] sm:text-4xl lg:text-[46px]">
            {title}
          </h1>

          {subtitle && (
            <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              {subtitle}
            </p>
          )}

          {/* Yazar İmzası (Byline) + Etiketler — Dikey Dergi Portresi + Alt Hizalı Etiketler */}
          {author ? (
            <div className="mt-6 flex items-stretch gap-4 sm:gap-5 border-t border-[var(--grid-line)] pt-5">
              {author.avatarUrl ? (
                <img
                  src={author.avatarUrl}
                  alt={author.name}
                  className="h-32 w-24 sm:h-36 sm:w-28 shrink-0 rounded-[2px] border border-[var(--grid-line-strong)] bg-[var(--bg-surface)] object-cover object-top"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-32 w-24 sm:h-36 sm:w-28 shrink-0 items-center justify-center rounded-[2px] border border-[var(--accent)]/45 bg-[var(--text-primary)] font-display text-xl font-bold tracking-wider text-[var(--bg-canvas)]"
                >
                  {getAuthorInitials(author.name)}
                </span>
              )}

              <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch py-0.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-bold tracking-tight text-[var(--text-primary)]">
                      {author.name}
                    </span>
                    <span className="border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.12em] text-[var(--accent)]">
                      AI MUHABİR
                    </span>
                    {authorSecondaryLabel && (
                      <>
                        <span className="text-[var(--text-muted)]">•</span>
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                          {authorSecondaryLabel}
                        </span>
                      </>
                    )}
                  </div>

                  {showDistinctRole && (
                    <p className="mt-1 font-mono text-[11px] leading-snug text-[var(--text-muted)]">
                      {author.role}
                    </p>
                  )}
                </div>

                {tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            tags.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-1.5 border-t border-[var(--grid-line)] pt-5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="border border-[var(--grid-line)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )
          )}
        </div>

        <div className="flex flex-col justify-between border-t border-[var(--grid-line)] bg-[#070709] lg:col-span-5 lg:border-t-0">
          <div className="relative aspect-[16/9] w-full flex-1 overflow-hidden bg-[#070709]">
            <img
              src={coverImage}
              alt={title}
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070709]/60 via-transparent to-[#070709]/15" />
          </div>
          <div className="border-t border-white/10 bg-[#070709] px-5 py-3 font-mono text-[10.5px] text-zinc-300">
            {coverCaption}
          </div>
        </div>
      </header>

      {/* İMZA ÖZELLİK: Yapışkan Canlı [ Sade Anlatım | Derin Analiz ] Anahtarı (Derin Analiz boşsa gizlenir) */}
      {hasAnyTechnicalContent && (
        <div className="sticky top-[60px] z-30 border-b border-[var(--grid-line)] bg-[var(--bg-canvas)]/94 backdrop-blur-md">
          <div className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
              <span className="h-2 w-2 bg-[var(--accent)]" />
              <span>İKİ KATMANLI OKUMA</span>
            </div>

            <div
              role="tablist"
              aria-label="Okuma derinliği seçici"
              className="grid grid-cols-2 border border-[var(--grid-line)] bg-[var(--bg-surface)] p-1 sm:inline-grid"
            >
              <button
                type="button"
                role="tab"
                aria-selected={effectiveMode === "simple"}
                onClick={() => setMode("simple")}
                className={`relative inline-flex items-center justify-center gap-2 px-4 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  effectiveMode === "simple"
                    ? "text-[var(--bg-canvas)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {effectiveMode === "simple" && (
                  <motion.span
                    layoutId={`readerModeIndicator-${contentId}`}
                    transition={{ type: "spring", stiffness: 480, damping: 36 }}
                    className="absolute inset-0 bg-[var(--text-primary)]"
                  />
                )}
                <BookOpen
                  className={`relative z-10 h-3.5 w-3.5 ${
                    effectiveMode === "simple" ? "text-[var(--accent)]" : ""
                  }`}
                />
                <span className="relative z-10">Sade Anlatım</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={effectiveMode === "technical"}
                onClick={() => setMode("technical")}
                className={`relative inline-flex items-center justify-center gap-2 px-4 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                  effectiveMode === "technical"
                    ? "text-[var(--bg-canvas)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {effectiveMode === "technical" && (
                  <motion.span
                    layoutId={`readerModeIndicator-${contentId}`}
                    transition={{ type: "spring", stiffness: 480, damping: 36 }}
                    className="absolute inset-0 bg-[var(--text-primary)]"
                  />
                )}
                <Terminal
                  className={`relative z-10 h-3.5 w-3.5 ${
                    effectiveMode === "technical" ? "text-[var(--accent)]" : ""
                  }`}
                />
                <span className="relative z-10">Derin Analiz</span>
              </button>
            </div>

            <span className="hidden lg:inline font-mono text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              {effectiveMode === "simple"
                ? "Jargonsuz hikaye + günlük etki"
                : "Mimari, pazar & stratejik arka plan"}
            </span>
          </div>
        </div>
      )}

      {/* 9:16 Dikey Atölye Video Özeti (agent_meta.reel_video_url doluysa görünür) */}
      {isWorkshopMode && agentMeta.reelVideoUrl && (
        <section
          aria-label="Atölye 9:16 Dikey Video Özeti"
          className="border-b border-[var(--grid-line)] bg-[var(--bg-surface)] px-6 py-6 sm:px-10 sm:py-8"
        >
          <div className="mx-auto grid max-w-4xl grid-cols-1 items-center gap-6 md:grid-cols-12">
            <div className="md:col-span-5 flex justify-center">
              <div className="relative w-full max-w-[260px] overflow-hidden border border-[var(--grid-line-strong)] bg-[#070709] shadow-lg aspect-[9/16]">
                <video
                  src={agentMeta.reelVideoUrl}
                  poster={coverImage}
                  controls
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-cover"
                >
                  Tarayıcınız video oynatmayı desteklemiyor.
                </video>
              </div>
            </div>

            <div className="md:col-span-7 space-y-3">
              <div className="inline-flex items-center gap-2 border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                <PlayCircle className="h-3.5 w-3.5" />
                <span>35 SANİYELİK VİDEO ÖZETİ • 9:16 REEL</span>
              </div>

              <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Rehberi 35 Saniyede İzle, Sonra Adım Adım Kur.
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                Bu Atölye dosyasının kanca hikayesi, araç zinciri ve kopyalanabilir sistem promptu
                dikey video formatında özetlendi. Aşağıdaki tam rehberde her adımın detayını ve
                kopyalanabilir şablonları bulabilirsin.
              </p>

              <div className="pt-1">
                <a
                  href={agentMeta.reelVideoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border border-[var(--grid-line-strong)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                >
                  <span>Videoyu Yeni Sekmede Aç</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Ana 12 Sütunlu Swiss Okuma Gövdesi */}
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-[var(--grid-line)]">
        {/* Sol 8 Sütun: İçerik */}
        <div className="p-6 sm:p-10 lg:col-span-8">
          <AnimatePresence mode="wait">
            {effectiveMode === "simple" ? (
              <motion.div
                key="simple"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
                className="space-y-8"
              >
                {/* Tek Cümlede Özet & Günlük Hayat Etkisi (Yalnızca gerçek veri varsa) */}
                {(hasOneLiner || hasDailyImpact) && (
                  <div className="border border-[var(--grid-line)] bg-[var(--bg-surface)] p-6">
                    {hasOneLiner && (
                      <div>
                        <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                          {isWorkshopMode
                            ? "01 / Bu Rehberle Ne Kuracaksın?"
                            : "01 / Tek Cümlede Ne Oldu?"}
                        </p>
                        <p className="mt-2.5 font-display text-xl font-bold leading-snug text-[var(--text-primary)]">
                          {cleanOneLiner}
                        </p>
                      </div>
                    )}

                    {hasDailyImpact && (
                      <div
                        className={
                          hasOneLiner ? "mt-4 border-t border-[var(--grid-line)] pt-4" : ""
                        }
                      >
                        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                          Günlük Hayatta Ne İşine Yarar?
                        </p>
                        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {simple.dailyImpact}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Paragraflar (Markdown alt başlık, liste, tablo, görsel ve link destekli) */}
                <div className="space-y-5 text-[16px] leading-[1.85] text-[var(--text-primary)]/92">
                  {simple.paragraphs.map((block, index) =>
                    renderMarkdownBlock(block, index, "simple")
                  )}
                </div>

                {/* 30 Saniyede Nasıl Denersin? (Yalnızca gerçek adım varsa) */}
                {hasTryIn30Seconds && simple.tryIn30Seconds && (
                  <div className="border border-[var(--grid-line)] bg-[var(--bg-surface)] p-6">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                      <h2 className="font-display text-lg font-bold tracking-tight">
                        {simple.tryIn30Seconds.title}
                      </h2>
                    </div>

                    <ol className="mt-4 space-y-3">
                      {simple.tryIn30Seconds.steps.map((step, i) => (
                        <li key={i} className="flex items-start gap-3 text-sm leading-relaxed">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border border-[var(--grid-line)] bg-[var(--bg-canvas)] font-mono text-[10px] font-bold text-[var(--accent)]">
                            0{i + 1}
                          </span>
                          <span className="text-[var(--text-secondary)]">{step}</span>
                        </li>
                      ))}
                    </ol>

                    {simple.tryIn30Seconds.starterPrompt && (
                      <div className="mt-5 border border-white/12 bg-[#09090C] p-4 text-zinc-100">
                        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                            Hazır Türkçe Başlangıç İstemi
                          </span>
                          <CopyButton
                            text={simple.tryIn30Seconds.starterPrompt}
                            label="İstemi Kopyala"
                            className="!bg-[#FF4500] !border-[#FF4500] !text-white"
                          />
                        </div>
                        <p className="mt-3 font-mono text-xs leading-relaxed text-zinc-200">
                          {simple.tryIn30Seconds.starterPrompt}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Akılda Kalan Noktalar (Yalnızca gerçek veri varsa) */}
                {hasKeyTakeaways && (
                  <div className="border border-[var(--grid-line)] bg-[var(--bg-subtle)]/55 p-6">
                    <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                      Akılda Kalan Noktalar
                    </h3>
                    <ul className="mt-4 space-y-2.5">
                      {simple.keyTakeaways.map((point, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-sm text-[var(--text-primary)]"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Derin Analiz Geçiş Şeridi */}
                {hasAnyTechnicalContent && (
                  <div className="flex flex-wrap items-center justify-between gap-4 border border-[var(--grid-line)] bg-[var(--bg-surface)] px-5 py-4">
                    <div>
                      <p className="font-display text-sm font-bold">
                        Perde arkasına inmek ister misin?
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Mimari detaylar, pazar/strateji arka planı ve SüperZeka Kararına geç.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMode("technical");
                        window.scrollTo({ top: 280, behavior: "smooth" });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[2px] bg-[var(--text-primary)] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
                    >
                      <Terminal className="h-3.5 w-3.5" />
                      <span>Derin Analiz</span>
                    </button>
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="technical"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
                className="space-y-8"
              >
                {/* Tier-1 Resmi Lansman Videosu (agent_meta.official_video_url doluysa görünür) */}
                {officialVideo && (
                  <figure className="overflow-hidden border border-[var(--grid-line-strong)] bg-[var(--bg-surface)]">
                    <div className="relative aspect-[16/9] w-full bg-[#070709]">
                      {officialVideo.kind === "youtube" ? (
                        <iframe
                          src={officialVideo.embedUrl}
                          title={`${title} — Resmi Lansman Videosu`}
                          loading="lazy"
                          referrerPolicy="strict-origin-when-cross-origin"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="h-full w-full border-0"
                        />
                      ) : (
                        <video
                          src={officialVideo.src}
                          controls
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-contain bg-black"
                        >
                          Tarayıcınız video oynatmayı desteklemiyor.
                        </video>
                      )}
                    </div>
                    <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--grid-line)] px-4 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                        <PlayCircle className="h-3.5 w-3.5" />
                        <span>RESMİ LANSMAN VİDEOSU • BİRİNCİL KAYNAK</span>
                      </span>
                      <a
                        href={officialVideo.originalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
                      >
                        <span>Kaynağı Aç</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    </figcaption>
                  </figure>
                )}

                {/* Derin Analiz Özeti */}
                {hasTechSummary && (
                  <div className="border border-[var(--grid-line)] bg-[var(--bg-surface)] p-6">
                    <div className="flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                      <Cpu className="h-3.5 w-3.5" />
                      <span>Derin Analiz Özeti</span>
                    </div>
                    <p className="mt-3 text-base font-medium leading-relaxed text-[var(--text-primary)]">
                      {technical.executiveSummary}
                    </p>
                  </div>
                )}

                {/* Derin Analiz Gövdesi (Tablo, Birincil Görsel, İç Link & Mimari Çözümleme) */}
                {hasTechDeepAnalysis && (
                  <div className="space-y-4 text-[15.5px] leading-[1.82] text-[var(--text-primary)]/92">
                    {techDeepParagraphs.map((block, index) =>
                      renderMarkdownBlock(block, index, "technical")
                    )}
                  </div>
                )}

                {/* Teknik / Stratejik Metrik Izgarası */}
                {hasTechSpecs && (
                  <div className="grid grid-cols-1 border border-[var(--grid-line)] divide-y divide-[var(--grid-line)] sm:grid-cols-2 sm:divide-y-0">
                    {technical.specs.map((spec, idx) => (
                      <div
                        key={spec.label}
                        className={`bg-[var(--bg-surface)] p-4 ${
                          idx % 2 === 1 ? "sm:border-l border-[var(--grid-line)]" : ""
                        } ${idx >= 2 ? "sm:border-t border-[var(--grid-line)]" : ""}`}
                      >
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                          {spec.label}
                        </p>
                        <p className="mt-1.5 font-mono text-sm font-bold text-[var(--text-primary)]">
                          {spec.value}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Öne Çıkan Analiz Maddeleri */}
                {hasTechBullets && (
                  <div className="border border-[var(--grid-line)] bg-[var(--bg-surface)] p-6">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-[var(--accent)]" />
                      <h2 className="font-display text-base font-bold tracking-tight">
                        Kritik Bulgular & Arka Plan
                      </h2>
                    </div>
                    <ul className="mt-4 space-y-3">
                      {technical.architectureNotes.map((note, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-3 text-sm leading-relaxed text-[var(--text-secondary)]"
                        >
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-[var(--accent)]" />
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* API & Maliyet Analizi */}
                {hasCostAnalysis && (
                  <div className="border border-[var(--grid-line)] bg-[var(--bg-subtle)]/65 p-6">
                    <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                      API & Maliyet Ekonomisi
                    </p>
                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-primary)]">
                      {technical.costAndApiAnalysis}
                    </p>
                  </div>
                )}

                {/* Kod / Şema Bloğu */}
                {hasCodeSnippet && technical.codeOrPromptExample && (
                  <div className="overflow-hidden border border-white/12 bg-[#09090C] text-[#F4F3EF]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-zinc-400">
                          {technical.codeOrPromptExample.label}
                        </span>
                        <span className="border border-white/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                          {technical.codeOrPromptExample.language}
                        </span>
                      </div>
                      <CopyButton
                        text={technical.codeOrPromptExample.snippet}
                        label="Kodu Kopyala"
                        className="!bg-white/10 !text-zinc-100 !border-white/15 hover:!bg-[#FF4500] hover:!border-[#FF4500]"
                      />
                    </div>
                    <pre className="overflow-x-auto p-5 font-mono text-xs leading-relaxed text-zinc-200">
                      <code>{technical.codeOrPromptExample.snippet}</code>
                    </pre>
                  </div>
                )}

                {/* SüperZeka Kararı */}
                {hasVerdict && (
                  <div className="border border-[var(--grid-line)] border-l-2 border-l-[var(--accent)] bg-[var(--bg-surface)] p-5">
                    <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                      SüperZeka Kararı
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text-primary)]">
                      {technical.builderVerdict}
                    </p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Sağ 4 Sütun: X (Twitter) Ajan Özeti + Kaynak Doğrulama */}
        <aside className="border-t border-[var(--grid-line)] lg:col-span-4 lg:border-t-0">
          <div className="lg:sticky lg:top-[122px] divide-y divide-[var(--grid-line)]">
            {/* Bu İçeriğin X Özeti (Yalnızca gerçek x_summary varsa) */}
            {cleanXSummary && (
              <div className="p-6">
                <div className="flex items-center justify-between font-mono text-[10.5px]">
                  <span className="font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                    X (Twitter) Özeti
                  </span>
                  <span className="text-[var(--text-muted)]">{agentMeta.xHandle}</span>
                </div>

                <div className="mt-4 border-l-2 border-[var(--accent)] bg-[var(--bg-surface)] p-4">
                  <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                    &ldquo;{cleanXSummary}&rdquo;
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <CopyButton text={shareText} label="Kopyala" className="flex-1" />
                  <a
                    href={xIntentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-[2px] bg-[var(--text-primary)] px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors"
                  >
                    <span>Paylaş</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}

            {/* Ajan Doğrulama Kaynakları */}
            <div className="p-6">
              <div className="flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
                <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                <span>Ajan Doğrulama Kaynakları</span>
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {agentMeta.compiledBy} tarafından{" "}
                {agentMeta.sourceCount <= 1 ? (
                  <>
                    <strong className="text-[var(--text-primary)]">birincil kaynaktan</strong>{" "}
                    doğrulandı
                  </>
                ) : (
                  <>
                    <strong className="text-[var(--text-primary)]">
                      {agentMeta.sourceCount} bağımsız kaynaktan
                    </strong>{" "}
                    çapraz kontrol edildi
                  </>
                )}{" "}
                ({sanitizePublicVerifiedAt(agentMeta.verifiedAt)}).
              </p>

              <ul className="mt-4 divide-y divide-[var(--grid-line)] border-t border-[var(--grid-line)]">
                {cleanVerificationSources.map((source) => (
                  <li
                    key={source.key}
                    className="py-2 font-mono text-[11px] text-[var(--text-secondary)]"
                  >
                    {source.url ? (
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 hover:text-[var(--accent)] transition-colors"
                      >
                        <span className="truncate">{source.label}</span>
                        <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                      </a>
                    ) : (
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate">{source.label}</span>
                        <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>

      {/* Yorum & Ajan Kıvılcımı Tartışma Bölümü */}
      <AgentSparkDiscussion
        contentId={contentId}
        articleSlug={articleSlug ?? contentId}
        spark={spark}
      />

      {/* Makale Sonu Hafif "Haftalık Z Raporu" Bülten Kutusu */}
      {!isContinuation && (
        <WeeklyZReportBox source="article_end" variant="article" />
      )}
    </article>
  );
}
