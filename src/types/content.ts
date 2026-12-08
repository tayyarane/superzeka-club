// Supabase & AI Ajanı entegrasyonuna hazır temiz veri kontratları

export type ReadingMode = "simple" | "technical";

export type AudienceLevel = "everyone" | "maker" | "technical";

export type NewsCategory = "Modeller" | "Girişim" | "Türkiye" | "Donanım";

export type WorkshopTrack = "Günlük Hayat" | "Üretim Masası";

export type ToolCategory = "Sohbet" | "Kod" | "Görsel" | "Ses & Video" | "Üretkenlik";

export type PricingTier =
  | "Ücretsiz"
  | "Freemium"
  | "Ücretli"
  | "API / Kısıtlı Lisans";

export interface ArticleAuthor {
  id?: string;
  slug?: string;
  name: string;
  role?: string;
  desk?: string;
  avatarUrl?: string | null;
}

export interface AgentMeta {
  compiledBy: string;
  sourceCount: number;
  sources: string[];
  verifiedAt: string;
  xSummary: string;
  xHandle: string;
  reelVideoUrl?: string;
  officialVideoUrl?: string;
}

export interface DiscussionComment {
  id: string;
  author: string;
  role: string;
  content: string;
  timestamp: string;
  upvotes: number;
}

export interface AgentSpark {
  question: string;
  contextHint: string;
  promptTag: string;
  initialComments: DiscussionComment[];
}

export interface SimpleContent {
  tldr: string;
  dailyImpact: string;
  paragraphs: string[];
  tryIn30Seconds?: {
    title: string;
    steps: string[];
    starterPrompt?: string;
  };
  keyTakeaways: string[];
}

export interface TechnicalContent {
  executiveSummary: string;
  deepAnalysis?: string;
  architectureNotes: string[];
  specs: {
    label: string;
    value: string;
  }[];
  costAndApiAnalysis: string;
  codeOrPromptExample?: {
    label: string;
    language: string;
    snippet: string;
  } | null;
  builderVerdict: string;
}

export interface NewsArticle {
  id: string;
  editionCode: string;
  slug: string;
  title: string;
  subtitle: string;
  category: NewsCategory;
  beat?: string;
  deskLabel?: string;
  categoryLabel?: string;
  author?: ArticleAuthor;
  publishedAt: string;
  publishedAtIso?: string;
  publishedTime: string;
  readTimeMinutes: number;
  coverImage: string;
  coverCaption: string;
  isHeadline?: boolean;
  isPinned?: boolean;
  views?: number;
  tags: string[];
  agentMeta: AgentMeta;
  simple: SimpleContent;
  technical: TechnicalContent;
  spark: AgentSpark;
}

export interface WorkshopGuide {
  id: string;
  editionCode: string;
  slug: string;
  title: string;
  subtitle: string;
  track: WorkshopTrack;
  beat?: string;
  deskLabel?: string;
  categoryLabel?: string;
  author?: ArticleAuthor;
  audienceBadge: string;
  difficulty: "Başlangıç" | "Orta" | "İleri";
  duration: string;
  toolsNeeded: string[];
  tags?: string[];
  publishedAt: string;
  publishedAtIso?: string;
  coverImage: string;
  coverCaption: string;
  featuredOnHome?: "life" | "maker";
  agentMeta: AgentMeta;
  simple: SimpleContent;
  technical: TechnicalContent;
  spark: AgentSpark;
}

export interface AiTool {
  id: string;
  slug: string;
  name: string;
  maker: string;
  tagline: string;
  description: string;
  categories: ToolCategory[];
  pricing: PricingTier;
  pricingDetail: string;
  turkishScore: number | null;
  turkishNote: string;
  bestFor: string;
  url: string;
  featuredOnHome?: boolean;
  isOpenWeights?: boolean;
  minVramGb?: number | null;
  minRamGb?: number | null;
  parametersLabel?: string | null;
  ollamaCmd?: string | null;
  hfDownloadUrl?: string | null;
  createdAtIso?: string | null;
  updatedAt: string;
}

export interface ClubPrompt {
  id: string;
  title: string;
  category: "Günlük Hayat" | "Yazılım" | "Öğrenme" | "İçerik" | "İş & Analiz";
  author: string;
  authorRole: string;
  description: string;
  promptText: string;
  recommendedModel: string;
  saves: number;
  isPromptOfTheDay?: boolean;
  createdAt: string;
}

export interface ShowcaseItem {
  id: string;
  title: string;
  makerName: string;
  makerTag: string;
  summary: string;
  stack: string[];
  buildTime: string;
  upvotes: number;
  demoLabel: string;
  createdAt: string;
}

export interface SocialPulsePost {
  id: string;
  handle: string;
  displayName: string;
  timestamp: string;
  content: string;
  tag: string;
  likes: number;
  reposts: number;
  linkedSlug?: string;
}

export interface LiveTickerItem {
  id: string;
  label: string;
  headline: string;
  time: string;
  source: string;
  href: string;
}
