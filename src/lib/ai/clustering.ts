import type { ScannedFeedItem } from "@/lib/ai/rss-scanner";

export interface StoryCluster {
  id: string;
  title: string;
  url: string;
  summary: string;
  source_name: string;
  desk: string;
  tier: number;
  published_at: string | null;
  score: number;
  max_tier_weight: number;
  convergence_bonus: number;
  recency_score: number;
  source_count: number;
  source_names: string[];
  related_urls: string[];
  combined_summaries: string[];
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "over", "after",
  "about", "your", "their", "what", "when", "where", "which", "while", "how",
  "why", "new", "now", "more", "than", "just", "will", "have", "has", "are",
  "was", "were", "can", "not", "but", "all", "its", "out", "you", "our", "via",
  "says", "said", "launches", "launch", "announces", "announce", "introduces",
  "releases", "release", "update", "updates", "report", "news", "blog", "post",
  "ile", "için", "olan", "olarak", "daha", "yeni", "bir", "veya", "gibi", "kadar",
  "üzerinde", "hakkında", "yapay", "zeka", "artificial", "intelligence", "model", "models",
]);

const ENTITY_PATTERNS = [
  "openai", "anthropic", "claude", "chatgpt", "gpt-5", "gpt-4o", "gpt-4", "o3", "o4",
  "deepmind", "gemini", "google", "meta", "llama", "nvidia", "blackwell", "rubin",
  "deepseek", "qwen", "mistral", "hugging face", "huggingface", "microsoft", "copilot",
  "apple", "amazon", "aws", "cloudflare", "vercel", "langchain", "cursor", "perplexity",
  "grok", "xai", "sora", "veo", "midjourney", "flux", "runway", "elevenlabs", "comfyui",
  "replicate", "stanford", "mit", "berkeley", "arxiv", "mcp", "vllm", "ollama",
];

function normalizeTokens(text: string): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9çğıöşü\-\s]/gi, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  return new Set(cleaned);
}

function extractEntities(text: string): Set<string> {
  const lower = text.toLowerCase();
  const entities = new Set<string>();
  for (const pattern of ENTITY_PATTERNS) {
    if (lower.includes(pattern)) {
      entities.add(pattern);
    }
  }
  return entities;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function shareEvent(
  tokensA: Set<string>,
  entitiesA: Set<string>,
  tokensB: Set<string>,
  entitiesB: Set<string>
): boolean {
  const jaccard = jaccardSimilarity(tokensA, tokensB);
  if (jaccard >= 0.34) return true;

  // Ortak büyük varlık (örn. "openai" veya "deepseek") + en az 2 ortak anlamlı kelime
  let sharedEntity = false;
  for (const ent of entitiesA) {
    if (entitiesB.has(ent)) {
      sharedEntity = true;
      break;
    }
  }
  if (!sharedEntity) return false;

  let overlap = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) overlap += 1;
  }
  return overlap >= 3;
}

function computeRecencyScore(publishedAt: string | null): number {
  if (!publishedAt) return 0.6;
  const ts = Date.parse(publishedAt);
  if (!Number.isFinite(ts)) return 0.6;
  const ageHours = Math.max(0, (Date.now() - ts) / (1000 * 60 * 60));
  if (ageHours >= 18) return 0.1;
  // 0 saat -> 1.5 puan, 18 saat -> 0.1 puan
  return Number((1.5 - (ageHours / 18) * 1.4).toFixed(2));
}

function pickPrimaryItem(items: ScannedFeedItem[]): ScannedFeedItem {
  return [...items].sort((a, b) => {
    // Tier 1 (Ana Lab) > Tier 3 (Derin Analiz) > Tier 2 (Basın) > Tier 5 (TR) > Tier 4 (Aggregator)
    if (b.weight !== a.weight) return b.weight - a.weight;
    const summaryDiff = b.summary.length - a.summary.length;
    if (Math.abs(summaryDiff) > 60) return summaryDiff;
    const ta = a.published_at ? Date.parse(a.published_at) || 0 : 0;
    const tb = b.published_at ? Date.parse(b.published_at) || 0 : 0;
    return tb - ta;
  })[0];
}

/**
 * Aynı olayı işleyen farklı kaynakları tek kümede birleştirir ve skorlar:
 * `score = max_tier_weight + convergence_bonus + recency_score`
 * Her ek bağımsız kaynak için `+1.5` convergence bonusu eklenir.
 */
export function clusterAndScoreCandidates(
  items: ScannedFeedItem[],
  maxClusters = 20
): StoryCluster[] {
  interface WorkingCluster {
    items: ScannedFeedItem[];
    tokens: Set<string>;
    entities: Set<string>;
  }

  const working: WorkingCluster[] = [];

  for (const item of items) {
    const itemTokens = normalizeTokens(item.title);
    const itemEntities = extractEntities(`${item.title} ${item.summary.slice(0, 140)}`);

    let matched: WorkingCluster | null = null;
    for (const cluster of working) {
      if (shareEvent(cluster.tokens, cluster.entities, itemTokens, itemEntities)) {
        matched = cluster;
        break;
      }
    }

    if (matched) {
      matched.items.push(item);
      for (const tok of itemTokens) matched.tokens.add(tok);
      for (const ent of itemEntities) matched.entities.add(ent);
    } else {
      working.push({
        items: [item],
        tokens: itemTokens,
        entities: itemEntities,
      });
    }
  }

  const clusters: StoryCluster[] = working.map((cluster, idx) => {
    const primary = pickPrimaryItem(cluster.items);
    const uniqueSourceNames = Array.from(
      new Set(cluster.items.map((it) => it.source_name.trim()).filter(Boolean))
    );
    const maxTierWeight = Math.max(...cluster.items.map((it) => it.weight || 1.5));
    const convergenceBonus = Number(
      (Math.max(0, uniqueSourceNames.length - 1) * 1.5).toFixed(2)
    );

    const freshestPub = cluster.items
      .map((it) => it.published_at)
      .filter((d): d is string => Boolean(d))
      .sort((a, b) => (Date.parse(b) || 0) - (Date.parse(a) || 0))[0] ?? primary.published_at;

    const recencyScore = computeRecencyScore(freshestPub);
    const signalBonus = cluster.items.some((it) => (it.points ?? 0) >= 250) ? 0.35 : 0;
    const score = Number(
      (maxTierWeight + convergenceBonus + recencyScore + signalBonus).toFixed(2)
    );

    // En zengin 3 farklı URL'i Readability tam metin okuması için sakla (Tier ağırlığına göre)
    const sortedUrls = [...cluster.items]
      .sort((a, b) => b.weight - a.weight)
      .map((it) => it.url);
    const relatedUrls = Array.from(new Set(sortedUrls)).slice(0, 3);

    const combinedSummaries = Array.from(
      new Set(
        cluster.items
          .map((it) => `${it.source_name}: ${it.summary.slice(0, 260)}`.trim())
          .filter(Boolean)
      )
    ).slice(0, 4);

    return {
      id: `cl-${idx + 1}`,
      title: primary.title,
      url: primary.url,
      summary: primary.summary,
      source_name: primary.source_name,
      desk: primary.desk,
      tier: primary.tier,
      published_at: freshestPub ?? null,
      score,
      max_tier_weight: maxTierWeight,
      convergence_bonus: convergenceBonus,
      recency_score: recencyScore,
      source_count: uniqueSourceNames.length,
      source_names: uniqueSourceNames,
      related_urls: relatedUrls,
      combined_summaries: combinedSummaries,
    };
  });

  return clusters
    .sort((a, b) => b.score - a.score)
    .slice(0, maxClusters);
}
