import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { safeAdminUpdate } from "../src/lib/admin-db";
import { runTaskLLM } from "../src/lib/ai-router";
import {
  buildArticleCoverPrompt,
  extensionForMimeType,
  generateImageWithIpek,
  mirrorOfficialImageToSupabaseStorage,
  uploadImageToSupabaseStorage,
} from "../src/lib/ai/image-gen";
import { getInternalLinkCandidates } from "../src/lib/ai/memory";
import { BEAT_DESCRIPTORS, parseBeatKey, type BeatKey } from "../src/lib/editorial-desks";
import {
  DESK_VOICE_PROFILES,
  detectForbiddenCliches,
  formatResearchDossierForPrompt,
  MIN_DEEP_ANALYSIS_WORDS,
  NATURAL_TURKISH_QUALITY_SHIELD,
} from "../src/lib/pipeline-engine";
import {
  KEREM_MIN_VERIFIED_CHARS,
  researchTopic,
  type ResearchDossier,
} from "../src/lib/researcher";

const PROTECTED_MANIFESTO_SLUG =
  "yayin-hayatina-basladik-gurultusuz-yapay-zeka-gazeteciligi";

const BAD_COVER_URL_PATTERNS = [
  /^\/images\/editorial-/i,
  /static\.arxiv\.org/i,
  /info\.arxiv\.org/i,
  /arxiv[-_]?logo/i,
  /default-og/i,
  /social-logo/i,
  /brand-logo/i,
];

const UpgradedDraftSchema = z.object({
  title: z.string().min(10),
  summary_simple: z.string().min(40),
  one_liner: z.string().min(20),
  daily_impact: z.string().min(20),
  content: z.string().min(300),
  technical_summary: z.string().min(40),
  technical_content: z.string().min(500),
  technical_bullets: z.array(z.string().min(6)).min(3).max(8),
  verdict: z.string().min(20),
});

type UpgradedDraft = z.infer<typeof UpgradedDraftSchema>;

const ArdaCheckSchema = z.object({
  T1_zero_hallucination: z.object({
    status: z.enum(["PASS", "FAIL"]),
    evidence: z.string().min(4),
  }),
  T2_table_honesty: z.object({
    status: z.enum(["PASS", "FAIL"]),
    evidence: z.string().min(4),
  }),
});

type ArdaCheckReport = z.infer<typeof ArdaCheckSchema>;

const KaanGateSchema = z.object({
  K1_layer_separation: z.object({
    status: z.enum(["PASS", "FAIL"]),
    reason: z.string().min(4),
  }),
  K2_simple_structure_jargon: z.object({
    status: z.enum(["PASS", "FAIL"]),
    reason: z.string().min(4),
  }),
  K3_cliche_hygiene: z.object({
    status: z.enum(["PASS", "FAIL"]),
    reason: z.string().min(4),
  }),
  K4_desk_fingerprint: z.object({
    status: z.enum(["PASS", "FAIL"]),
    reason: z.string().min(4),
  }),
  K5_concrete_critique: z.object({
    status: z.enum(["PASS", "FAIL"]),
    reason: z.string().min(4),
  }),
  K6_seo_packaging: z.object({
    status: z.enum(["PASS", "FAIL"]),
    reason: z.string().min(4),
  }),
  copy_edit_patch: z
    .object({
      title: z.string().min(8).nullable().optional(),
      summary_simple: z.string().min(40).nullable().optional(),
      content_replacements: z
        .array(
          z.object({
            find: z.string().min(2),
            replace: z.string(),
          })
        )
        .max(10)
        .optional(),
    })
    .nullable()
    .optional(),
});

type KaanGateReport = z.infer<typeof KaanGateSchema>;
type DbRow = Record<string, unknown>;

function loadLocalEnvIfPresent(): void {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function parseCliArgs(argv: string[]): {
  limit: number;
  dryRun: boolean;
  slug: string;
  help: boolean;
} {
  let limit = Number(process.env.UPGRADE_LIMIT ?? 5);
  if (!Number.isFinite(limit) || limit < 1) limit = 5;
  limit = Math.min(30, Math.round(limit));

  let dryRun =
    String(process.env.DRY_RUN ?? "").toLowerCase() === "true" ||
    String(process.env.DRY_RUN ?? "") === "1";
  let slug = (process.env.UPGRADE_SLUG ?? "").trim();
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--dry-run" || arg === "--dry_run") {
      dryRun = true;
    } else if (arg === "--limit" && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n >= 1) limit = Math.min(30, Math.round(n));
    } else if (arg.startsWith("--limit=")) {
      const n = Number(arg.slice("--limit=".length));
      if (Number.isFinite(n) && n >= 1) limit = Math.min(30, Math.round(n));
    } else if (arg === "--slug" && argv[i + 1]) {
      slug = argv[++i].trim();
    } else if (arg.startsWith("--slug=")) {
      slug = arg.slice("--slug=".length).trim();
    }
  }

  return { limit, dryRun, slug, help };
}

function printUsage(): void {
  console.log(`
SüperZeka.club — Eski Arşiv Yükseltme Motoru (v2 Kalite Yükseltici)

Kullanım:
  npm run newsroom:upgrade-legacy -- [--limit 5] [--dry-run] [--slug <haber-slug>]

Parametreler:
  --limit <N>    Yükseltilecek en fazla eski makale sayısı (varsayılan: 5, maks: 30)
  --dry-run      Veritabanına yazmadan Kerem + Yazar + Arda + Kaan simülasyonu yapar
  --slug <slug>  Yalnızca belirtilen tek bir haberi hedef alır

Güvenlik Garantileri:
  - \`id\`, \`slug\`, \`published_at\`, \`views\`, \`x_posted_at\`, \`x_tweet_id\` kolonlarına ASLA dokunmaz.
  - X'e tekrar paylaşım yapmaz.
  - Kerem <600 krk bulursa veya Arda+Kaan onayı çıkmazsa mevcut canlı makaleyi BOZMADAN atlar.
  - \`is_pinned = true\` ve manifesto makalesi her zaman korumalıdır.
`);
}

function asStr(val: unknown, fallback = ""): string {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : fallback;
}

function asRecord(val: unknown): DbRow | null {
  return val && typeof val === "object" && !Array.isArray(val) ? (val as DbRow) : null;
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function needsCoverUpgrade(coverUrl: string): boolean {
  const clean = coverUrl.trim();
  if (!clean) return true;
  if (!/^https?:\/\//i.test(clean)) return true;
  return BAD_COVER_URL_PATTERNS.some((re) => re.test(clean));
}

function isAlreadyUpgradedOrV2Approved(row: DbRow): boolean {
  const meta = asRecord(row.agent_meta);
  if (!meta) return false;
  if (meta.upgraded_v2 === true || String(meta.upgraded_v2).toLowerCase() === "true") {
    return true;
  }
  const gate = asRecord(meta.editorial_gate);
  const decision = asStr(gate?.decision).toLowerCase();
  if (decision === "approved" || decision === "approved_with_copy_edit") {
    return true;
  }
  return false;
}

function createAdminSupabaseFromEnv(): SupabaseClient {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim() || "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortam değişkenleri gereklidir."
    );
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

async function generateUpgradedDraft(params: {
  row: DbRow;
  beat: BeatKey;
  dossier: ResearchDossier;
  internalLinksText: string;
  previousDraft?: UpgradedDraft;
  failedChecks?: string[];
}): Promise<{ draft: UpgradedDraft; usedModel: string; authorName: string; reporterSlug: string }> {
  const beatInfo = BEAT_DESCRIPTORS[params.beat];
  const voiceProfile = DESK_VOICE_PROFILES[params.beat];
  const reporterSlug = beatInfo.reporterSlug;
  const authorName = beatInfo.defaultReporterName;

  const box2HasNumbers =
    params.dossier.box2_verified_numbers !== "VERİ YOK" &&
    Array.isArray(params.dossier.box2_verified_numbers) &&
    params.dossier.box2_verified_numbers.length > 0;

  const tableInstruction = box2HasNumbers
    ? `1. Kerem'in KUTU 2 (Doğrulanmış Sayılar) verilerinden temiz bir **Markdown tablo** (\`| Metrik / Model | Değer | Not |\`) kur; tabloya yalnızca KUTU 2 veya birincil kaynak metninde birebir geçen sayıları yaz.`
    : `1. **TABLO YASAĞI:** Kerem'in KUTU 2 alanı **"VERİ YOK"** olarak kilitlidir. Kesinlikle Markdown tablo açma ve hiçbir sayı/yüzde/benchmark uydurma.`;

  const box5Media = params.dossier.box5_official_media ?? params.dossier.officialMedia ?? [];
  const inlineCharts = box5Media.length >= 2 ? box5Media.slice(1, 3) : [];
  const inlineChartBlock =
    inlineCharts.length > 0
      ? `\n[ZORUNLU BİRİNCİL GRAFİK / DİYAGRAM GÖMME — KUTU 5 KAPAK DIŞI]\nAşağıdaki kapak dışı resmi grafiklerden en az ${inlineCharts.length} tanesini Derin Analiz'in ilgili alt başlığının altına birebir Markdown görsel + kaynak atfı olarak ZORUNLU göm:\n${inlineCharts
          .map(
            (m, i) =>
              `${i + 1}) ![${m.caption.replace(/[\[\]]/g, "")}](${m.imageUrl})\n   *Kaynak: ${m.sourceName}*`
          )
          .join("\n")}\n`
      : "";

  const surgicalRevisionBlock =
    params.previousDraft && params.failedChecks && params.failedChecks.length > 0
      ? `\n\n[CERRAHİ REVİZYON TALİMATI — TEK TUR]\nAşağıdaki taslağı koru ve YALNIZCA FAIL işaretlenen somut kusurları ameliyat ederek eksiksiz düzelt:\n${params.failedChecks
          .map((c, idx) => `${idx + 1}. ${c}`)
          .join("\n")}\n\n[MEVCUT TASLAK]\n- Başlık: ${params.previousDraft.title}\n- Spot: ${
          params.previousDraft.summary_simple
        }\n- Sade Anlatım:\n${params.previousDraft.content}\n\n- Derin Analiz:\n${
          params.previousDraft.technical_content
        }\n`
      : "";

  const dossierBlock = formatResearchDossierForPrompt(params.dossier);
  const primaryExcerpt = (params.dossier.primarySourceExcerpt || "").slice(0, 12_000);

  const userPrompt = `Aşağıdaki mevcut SüperZeka.club arşiv haberini bugünkü 12 ajanlı v2 yayın kalitesine yükselt.${surgicalRevisionBlock}

${NATURAL_TURKISH_QUALITY_SHIELD}

MASA MUHABİRİ KİMLİĞİN, SORGULAMA EKSENİN VE İMZA KURALIN:
- Kimlik: ${voiceProfile.persona}
- Zorunlu Sorgulama Ekseni: ${voiceProfile.checklist}
- İmza Kuralı: ${voiceProfile.signatureRule}
- Böyle yazarım (Örnek): "${voiceProfile.goodExample}"
- Böyle ASLA yazmam: "${voiceProfile.badExample}"
- KİLİT KURAL: Kerem'in 5 Kutulu Dossier'ı ve aşağıdaki birincil kaynak tam metni dışından TEK BİR sayı, tarih, fiyat veya olgusal iddia ASLA ekleme!

HABER BİLGİSİ:
- Mevcut Başlık: ${asStr(params.row.title)}
- Birincil Kaynak: ${asStr(params.row.source_name, "Birincil Kaynak")} (${asStr(params.row.source_url)})
- Masa: ${params.beat} (${beatInfo.deskLabel})

[KEREM'İN 5 KUTULU KİLİTLİ ARAŞTIRMA DOSYASI]
${dossierBlock}
${inlineChartBlock}
[DOĞRULANMIŞ BİRİNCİL KAYNAK TAM METNİ]
${primaryExcerpt}

[İÇ LİNK ADAYLARI — SÜPERZEKA.CLUB ARŞİVİ]
${params.internalLinksText}

KATMAN KURALLARI:
- **Sade Anlatım (\`content\`):** 220–320 kelime. Sıfır teknik jargon, ilk cümlede doğrudan somut etki/gerilim (asla sözlük tanımı yok), günlük hayattan 1 somut benzetme ve sonunda 3 maddelik \`## Özetle Ne Değişti?\` bölümü.
- **Derin Analiz (\`technical_content\`):** 550–850 kelime (kesin alt sınır 500+ kelime). Sade Anlatım'ı tekrar etme; mimari mekanizma, pazar/strateji ve mutlaka \`## Eksik / Risk / Maliyet\` alt başlığı altında habere özel somut kısıtları yaz.
${tableInstruction}
- Spot özet (\`summary_simple\`): 130–165 karakter bandında net, klişesiz, somut cümle.
- İç link adayı varsa Derin Analiz içine 1–2 doğal \`[Metin](/nabiz/slug)\` iç linki ekle.

YALNIZCA geçerli JSON nesnesi döndür:
{
  "title": "Somut, klişesiz, dikkat çekici Türkçe başlık",
  "summary_simple": "130-165 karakter spot özet",
  "one_liner": "Tek cümlede haberin özü",
  "daily_impact": "Okurun günlük iş/hayatına 1-2 cümlelik somut etkisi",
  "content": "220-320 kelimelik Markdown Sade Anlatım gövdesi (## Özetle Ne Değişti? dahil)",
  "technical_summary": "Derin Analiz için 2-3 cümlelik yönetici özeti",
  "technical_content": "550-850 kelimelik Markdown Derin Analiz gövdesi (### alt başlıklar, tablo/grafik ve ## Eksik / Risk / Maliyet dahil)",
  "technical_bullets": ["3-6 adet somut teknik/stratejik bulgu"],
  "verdict": "SüperZeka Kararı — 1-2 cümlelik net editoryal hüküm"
}`;

  const llm = await runTaskLLM<UpgradedDraft>({
    tier: "writer",
    agentSlug: reporterSlug,
    userPrompt,
    jsonMode: true,
    temperature: 0.4,
    maxOutputTokens: 8192,
    schema: UpgradedDraftSchema,
    fallbackSystemPrompt: `Sen SüperZeka.club'ın ${beatInfo.deskLabel} masası muhabiri ${authorName}'sin. ${voiceProfile.persona}\n\n${NATURAL_TURKISH_QUALITY_SHIELD}`,
  });

  if (!llm.data) {
    throw new Error("Yazar çıktısı JSON şemasına uygun ayrıştırılamadı.");
  }

  return {
    draft: llm.data,
    usedModel: `${llm.usedProvider}/${llm.usedModel}`,
    authorName: llm.agentName || authorName,
    reporterSlug,
  };
}

async function runArdaAndKaanGate(params: {
  draft: UpgradedDraft;
  beat: BeatKey;
  dossier: ResearchDossier;
  internalLinksCount: number;
}): Promise<{
  approved: boolean;
  decision: "approved" | "approved_with_copy_edit" | "rejected";
  finalDraft: UpgradedDraft;
  arda: ArdaCheckReport;
  kaan: KaanGateReport;
  failedChecks: string[];
  scorecard: string;
}> {
  const beatInfo = BEAT_DESCRIPTORS[params.beat];
  const voiceProfile = DESK_VOICE_PROFILES[params.beat];
  const dossierFullBlock = formatResearchDossierForPrompt(params.dossier);
  const rawExcerptBlock = (params.dossier.primarySourceExcerpt || "").slice(0, 12_000);

  // 1) Arda — T1 & T2 Gerçeklik Denetimi
  const ardaPrompt = `Sen Arda, SüperZeka.club Doğrulama Masası Denetçisisin. Üsluba bakma; %100 gerçeklik denetimi yap.
Bir sayı, metrik, model adı veya teknik bulgu KUTU 2 özetinde listelenmemiş olsa dahi aşağıdaki [DOĞRULANMIŞ BİRİNCİL KAYNAK TAM METNİ] içinde geçiyorsa O VERİ DOĞRUDUR (PASS) — yanlış FAIL verme.

2 SİYAH-BEYAZ TEST:
1. T1_zero_hallucination: Her sayı, tarih, model/ürün adı, fiyat ve olgusal iddia Dossier'da VEYA birincil kaynak tam metninde geçiyor mu?
2. T2_table_honesty: KUTU 2 = "${
    params.dossier.box2_verified_numbers === "VERİ YOK"
      ? "VERİ YOK"
      : `${params.dossier.box2_verified_numbers.length} doğrulanmış sayısal veri`
  }". Veri yokken uydurma tablo açılmamış mı, veri varken temiz tablo konulmuş mu?

[KEREM DOSSIER]
${dossierFullBlock}

[DOĞRULANMIŞ BİRİNCİL KAYNAK TAM METNİ (${rawExcerptBlock.length} krk)]
${rawExcerptBlock}

[TASLAK]
Başlık: ${params.draft.title}
Spot: ${params.draft.summary_simple}
Sade Anlatım:
${params.draft.content}

Derin Analiz Özeti: ${params.draft.technical_summary}
Derin Analiz:
${params.draft.technical_content}

Karar: ${params.draft.verdict}

YALNIZCA JSON dön:
{
  "T1_zero_hallucination": { "status": "PASS", "evidence": "..." },
  "T2_table_honesty": { "status": "PASS", "evidence": "..." }
}`;

  const ardaRes = await runTaskLLM<ArdaCheckReport>({
    tier: "reasoning",
    agentSlug: "arda",
    userPrompt: ardaPrompt,
    jsonMode: true,
    temperature: 0.1,
    schema: ArdaCheckSchema,
    fallbackSystemPrompt:
      "Sen Arda, SüperZeka.club Fact-Check Denetçisisin. T1 ve T2 siyah-beyaz gerçeklik testlerini uygularsın.",
  });

  const arda = ardaRes.data!;

  // 2) Kaan — K1–K6 Akşam Masası & Deterministik Kapılar
  const simpleWordCount = countWords(params.draft.content);
  const deepWordCount = countWords(params.draft.technical_content);
  const detectedCliches = detectForbiddenCliches(
    `${params.draft.title}\n${params.draft.summary_simple}\n${params.draft.content}\n${params.draft.technical_summary}\n${params.draft.technical_content}`
  );
  const deepTooShort = deepWordCount < MIN_DEEP_ANALYSIS_WORDS;

  const warnings: string[] = [];
  if (detectedCliches.length > 0) {
    warnings.push(
      `[KOD KLİŞE TARAYICISI — ZORUNLU K3 FAIL]: Yasaklı klişeler yakalandı: ${detectedCliches
        .map((c) => `"${c}"`)
        .join(", ")}. copy_edit_patch ile hepsini temizle.`
    );
  }
  if (deepTooShort) {
    warnings.push(
      `[KOD KELİME KAPISI — ZORUNLU K1 FAIL]: Derin Analiz ${deepWordCount} kelime (< ${MIN_DEEP_ANALYSIS_WORDS}).`
    );
  }

  const kaanPrompt = `Sen Kaan, SüperZeka.club Genel Yayın Yönetmenisin (Akşam Masası). K1–K6 siyah-beyaz baskı cetvelini uygula.
${warnings.length > 0 ? `\n${warnings.join("\n")}\n` : ""}
ARDA RAPORU:
- T1: ${arda.T1_zero_hallucination.status} — ${arda.T1_zero_hallucination.evidence}
- T2: ${arda.T2_table_honesty.status} — ${arda.T2_table_honesty.evidence}

MASA PROFİLİ (${beatInfo.deskLabel} — ${beatInfo.defaultReporterName}):
- Sorgulama Ekseni: ${voiceProfile.checklist}
- İmza Kuralı: ${voiceProfile.signatureRule}
- İç Link Adayı: ${params.internalLinksCount}

K1–K6 CETVELİ:
1. K1_layer_separation: Derin Analiz (${deepWordCount} kelime) Sade Anlatım'ı tekrar etmeden yeni teknik/stratejik derinlik sunuyor mu?
2. K2_simple_structure_jargon: Sade Anlatım (${simpleWordCount} kelime, 220–320 bandı) jargonsuz mu, 1 günlük benzetme ve ## Özetle Ne Değişti? var mı?
3. K3_cliche_hygiene: Yasaklı klişe veya sözlük tanımı girişi SIFIR mı?
4. K4_desk_fingerprint: Yazar masa sorgulama ekseni ve imza kuralına uymuş mu?
5. K5_concrete_critique: ## Eksik / Risk / Maliyet somut ve habere özel mi?
6. K6_seo_packaging: Başlık somut mu, spot 130–165 krk bandında mı (mevcut=${params.draft.summary_simple.length} krk)?

Yalnızca K3 veya K6 FAIL ise \`copy_edit_patch\` ile düzeltme yaması ver; aksi halde null dön.

[TASLAK]
Başlık: ${params.draft.title}
Spot (${params.draft.summary_simple.length} krk): ${params.draft.summary_simple}
Tek Cümle: ${params.draft.one_liner}
--- SADE ANLATIM (${simpleWordCount}w) ---
${params.draft.content}
--- DERİN ANALİZ (${deepWordCount}w) ---
${params.draft.technical_content}
--- KARAR ---
${params.draft.verdict}

YALNIZCA JSON dön:
{
  "K1_layer_separation": { "status": "PASS", "reason": "..." },
  "K2_simple_structure_jargon": { "status": "PASS", "reason": "..." },
  "K3_cliche_hygiene": { "status": "PASS", "reason": "..." },
  "K4_desk_fingerprint": { "status": "PASS", "reason": "..." },
  "K5_concrete_critique": { "status": "PASS", "reason": "..." },
  "K6_seo_packaging": { "status": "PASS", "reason": "..." },
  "copy_edit_patch": null
}`;

  const kaanRes = await runTaskLLM<KaanGateReport>({
    tier: "reasoning",
    agentSlug: "kaan",
    userPrompt: kaanPrompt,
    jsonMode: true,
    temperature: 0.15,
    schema: KaanGateSchema,
    fallbackSystemPrompt:
      "Sen Kaan, SüperZeka.club Genel Yayın Yönetmenisin. K1–K6 siyah-beyaz baskı cetvelini uygularsın.",
  });

  const kaan: KaanGateReport = { ...kaanRes.data! };

  if (deepTooShort) {
    kaan.K1_layer_separation = {
      status: "FAIL",
      reason: `Derin Analiz çok kısa (${deepWordCount} < ${MIN_DEEP_ANALYSIS_WORDS} kelime).`,
    };
  }
  if (detectedCliches.length > 0) {
    kaan.K3_cliche_hygiene = {
      status: "FAIL",
      reason: `Yasaklı klişeler yakalandı: ${detectedCliches.join(", ")}.`,
    };
  }

  // Copy-edit yamasını uygula (varsa ve yalnızca K3/K6 fail ise)
  const finalDraft: UpgradedDraft = { ...params.draft };
  const corePass =
    arda.T1_zero_hallucination.status === "PASS" &&
    arda.T2_table_honesty.status === "PASS" &&
    kaan.K1_layer_separation.status === "PASS" &&
    kaan.K2_simple_structure_jargon.status === "PASS" &&
    kaan.K4_desk_fingerprint.status === "PASS" &&
    kaan.K5_concrete_critique.status === "PASS";

  let copyEdited = false;
  if (
    corePass &&
    (kaan.K3_cliche_hygiene.status === "FAIL" || kaan.K6_seo_packaging.status === "FAIL") &&
    kaan.copy_edit_patch
  ) {
    if (kaan.copy_edit_patch.title) {
      finalDraft.title = kaan.copy_edit_patch.title.trim();
      copyEdited = true;
    }
    if (kaan.copy_edit_patch.summary_simple) {
      finalDraft.summary_simple = kaan.copy_edit_patch.summary_simple.trim();
      copyEdited = true;
    }
    for (const rep of kaan.copy_edit_patch.content_replacements ?? []) {
      if (rep.find && finalDraft.content.includes(rep.find)) {
        finalDraft.content = finalDraft.content.split(rep.find).join(rep.replace);
        copyEdited = true;
      }
      if (rep.find && finalDraft.technical_content.includes(rep.find)) {
        finalDraft.technical_content = finalDraft.technical_content
          .split(rep.find)
          .join(rep.replace);
        copyEdited = true;
      }
    }
  }

  const remainingCliches = detectForbiddenCliches(
    `${finalDraft.title}\n${finalDraft.summary_simple}\n${finalDraft.content}\n${finalDraft.technical_summary}\n${finalDraft.technical_content}`
  );
  const allPass =
    corePass &&
    kaan.K3_cliche_hygiene.status === "PASS" &&
    kaan.K6_seo_packaging.status === "PASS" &&
    remainingCliches.length === 0;
  const approvedWithCopyEdit =
    corePass && copyEdited && remainingCliches.length === 0 && !deepTooShort;

  const failedChecks: string[] = [];
  if (arda.T1_zero_hallucination.status === "FAIL") {
    failedChecks.push(`T1 (Halüsinasyon): ${arda.T1_zero_hallucination.evidence}`);
  }
  if (arda.T2_table_honesty.status === "FAIL") {
    failedChecks.push(`T2 (Tablo): ${arda.T2_table_honesty.evidence}`);
  }
  if (kaan.K1_layer_separation.status === "FAIL") {
    failedChecks.push(`K1 (Derinlik): ${kaan.K1_layer_separation.reason}`);
  }
  if (kaan.K2_simple_structure_jargon.status === "FAIL") {
    failedChecks.push(`K2 (Sade Anlatım): ${kaan.K2_simple_structure_jargon.reason}`);
  }
  if (kaan.K3_cliche_hygiene.status === "FAIL" || remainingCliches.length > 0) {
    failedChecks.push(
      `K3 (Klişe): ${
        remainingCliches.length > 0
          ? `Yasaklı klişeler kaldı: ${remainingCliches.join(", ")}`
          : kaan.K3_cliche_hygiene.reason
      }`
    );
  }
  if (kaan.K4_desk_fingerprint.status === "FAIL") {
    failedChecks.push(`K4 (Masa İmzası): ${kaan.K4_desk_fingerprint.reason}`);
  }
  if (kaan.K5_concrete_critique.status === "FAIL") {
    failedChecks.push(`K5 (Somut Kısıt): ${kaan.K5_concrete_critique.reason}`);
  }
  if (kaan.K6_seo_packaging.status === "FAIL" && !approvedWithCopyEdit) {
    failedChecks.push(`K6 (SEO): ${kaan.K6_seo_packaging.reason}`);
  }

  const scorecard = [
    `T1:${arda.T1_zero_hallucination.status}`,
    `T2:${arda.T2_table_honesty.status}`,
    `K1:${kaan.K1_layer_separation.status}`,
    `K2:${kaan.K2_simple_structure_jargon.status}`,
    `K3:${remainingCliches.length === 0 && (kaan.K3_cliche_hygiene.status === "PASS" || copyEdited) ? "PASS" : "FAIL"}`,
    `K4:${kaan.K4_desk_fingerprint.status}`,
    `K5:${kaan.K5_concrete_critique.status}`,
    `K6:${kaan.K6_seo_packaging.status}`,
  ].join(" ");

  if (allPass) {
    return {
      approved: true,
      decision: "approved",
      finalDraft,
      arda,
      kaan,
      failedChecks: [],
      scorecard,
    };
  }
  if (approvedWithCopyEdit) {
    return {
      approved: true,
      decision: "approved_with_copy_edit",
      finalDraft,
      arda,
      kaan,
      failedChecks: [],
      scorecard,
    };
  }

  return {
    approved: false,
    decision: "rejected",
    finalDraft,
    arda,
    kaan,
    failedChecks,
    scorecard,
  };
}

async function resolveCoverUpgrade(params: {
  supabase: SupabaseClient;
  slug: string;
  beat: BeatKey;
  draft: UpgradedDraft;
  dossier: ResearchDossier;
  existingCoverImage: string;
  existingCoverCaption: string;
  dryRun: boolean;
}): Promise<{
  coverImage: string;
  coverCaption: string;
  upgraded: boolean;
  method: string;
}> {
  if (!needsCoverUpgrade(params.existingCoverImage)) {
    return {
      coverImage: params.existingCoverImage,
      coverCaption: params.existingCoverCaption,
      upgraded: false,
      method: "kept_existing",
    };
  }

  const beatInfo = BEAT_DESCRIPTORS[params.beat];
  const officialHero = (params.dossier.box5_official_media ?? params.dossier.officialMedia ?? [])[0];

  if (params.dryRun) {
    return {
      coverImage: officialHero?.imageUrl || params.existingCoverImage || "/images/editorial-hero.jpg",
      coverCaption: officialHero
        ? `${officialHero.caption} — Kaynak: ${officialHero.sourceName}`
        : `${params.draft.title} — İpek Editoryal İllüstrasyonu`,
      upgraded: true,
      method: officialHero ? "dry_run_mirror_official" : "dry_run_ipek_generate",
    };
  }

  // 1) Kerem KUTU 5'te doğrulanmış birincil görsel/şema varsa Supabase Storage'a aynala
  if (officialHero?.imageUrl) {
    const mirrored = await mirrorOfficialImageToSupabaseStorage(params.supabase, {
      imageUrl: officialHero.imageUrl,
      slug: params.slug,
    });
    if (mirrored?.publicUrl) {
      return {
        coverImage: mirrored.publicUrl,
        coverCaption: `${officialHero.caption} — Kaynak: ${officialHero.sourceName}`.slice(0, 220),
        upgraded: true,
        method: "mirrored_official_primary",
      };
    }
  }

  // 2) Yoksa İpek ile 16:9 sıcak İsviçre dergi estetiğinde kapak üret
  try {
    const prompt = buildArticleCoverPrompt({
      title: params.draft.title,
      summary: params.draft.summary_simple,
      beat: params.beat,
      deskLabel: beatInfo.deskLabel,
    });
    const generated = await generateImageWithIpek({
      prompt,
      aspectRatio: "16:9",
    });
    const ext = extensionForMimeType(generated.mimeType);
    const uploaded = await uploadImageToSupabaseStorage(params.supabase, {
      path: `covers/legacy-v2-${params.slug}-${Date.now()}.${ext}`,
      bytes: generated.bytes,
      mimeType: generated.mimeType,
    });
    return {
      coverImage: uploaded.publicUrl,
      coverCaption: `${params.draft.title} — İpek / SüperZeka.club Editoryal İllüstrasyonu`.slice(
        0,
        220
      ),
      upgraded: true,
      method: `ipek_${generated.usedProvider}/${generated.usedModel}`,
    };
  } catch (err) {
    console.warn(
      `  ! İpek kapak üretilemedi (${params.slug}), mevcut kapak korunuyor:`,
      err instanceof Error ? err.message : err
    );
    return {
      coverImage: params.existingCoverImage,
      coverCaption: params.existingCoverCaption,
      upgraded: false,
      method: "cover_fallback_kept",
    };
  }
}

async function fetchLegacyCandidates(
  supabase: SupabaseClient,
  options: { limit: number; slug: string }
): Promise<DbRow[]> {
  if (options.slug) {
    if (options.slug === PROTECTED_MANIFESTO_SLUG) {
      console.warn(`[upgrade-legacy] Manifesto makalesi korumalıdır; atlandı.`);
      return [];
    }
    const { data, error } = await supabase
      .from("articles")
      .select("*")
      .eq("slug", options.slug)
      .eq("status", "published")
      .eq("section", "nabiz")
      .maybeSingle();

    if (error) {
      throw new Error(`Tekil makale okunamadı (${options.slug}): ${error.message}`);
    }
    if (!data) return [];
    const row = data as DbRow;
    if (row.is_pinned === true) {
      console.warn(`[upgrade-legacy] Sabitlenmiş makale (${options.slug}) korumalıdır; atlandı.`);
      return [];
    }
    return [row];
  }

  const { data, error } = await supabase
    .from("articles")
    .select("*")
    .eq("status", "published")
    .eq("section", "nabiz")
    .neq("slug", PROTECTED_MANIFESTO_SLUG)
    .order("published_at", { ascending: true })
    .limit(120);

  if (error) {
    throw new Error(`Eski makaleler okunamadı: ${error.message}`);
  }

  const rows = (data ?? []) as DbRow[];
  return rows
    .filter((row) => row.is_pinned !== true)
    .filter((row) => asStr(row.slug) !== PROTECTED_MANIFESTO_SLUG)
    .filter((row) => !isAlreadyUpgradedOrV2Approved(row))
    .slice(0, options.limit);
}

async function main(): Promise<void> {
  loadLocalEnvIfPresent();
  const { limit, dryRun, slug, help } = parseCliArgs(process.argv.slice(2));

  if (help) {
    printUsage();
    return;
  }

  const supabase = createAdminSupabaseFromEnv();
  console.log(
    `\n[upgrade-legacy] Başlatılıyor (mode=${dryRun ? "DRY_RUN" : "LIVE"}, limit=${limit}${
      slug ? `, slug=${slug}` : ""
    })`
  );

  const candidates = await fetchLegacyCandidates(supabase, { limit, slug });
  if (candidates.length === 0) {
    console.log("[upgrade-legacy] Yükseltilecek eski makale bulunamadı. Tüm arşiv güncel.");
    return;
  }

  console.log(`[upgrade-legacy] ${candidates.length} eski arşiv makalesi seçildi.\n`);

  let upgradedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < candidates.length; i += 1) {
    const row = candidates[i];
    const articleId = asStr(row.id);
    const articleSlug = asStr(row.slug);
    const existingTitle = asStr(row.title);
    const sourceUrl = asStr(row.source_url);
    const sourceName = asStr(row.source_name, "Birincil Kaynak");
    const existingMeta = asRecord(row.agent_meta) ?? {};
    const beat: BeatKey =
      parseBeatKey(row.beat ?? existingMeta.beat ?? row.category) ?? "models_code";

    console.log(
      `\n-------------------------------------------------------------\n[${i + 1}/${
        candidates.length
      }] ${articleSlug}\n  Mevcut Başlık: ${existingTitle}\n  Kaynak URL   : ${
        sourceUrl || "(YOK)"
      }\n  Masa (Beat)  : ${beat} (${BEAT_DESCRIPTORS[beat].deskLabel})`
    );

    if (!sourceUrl || !/^https?:\/\//i.test(sourceUrl)) {
      console.warn("  → ATLANDI: Geçerli birincil `source_url` yok (canlı makaleye dokunulmadı).");
      skippedCount += 1;
      continue;
    }

    try {
      // (a) Kerem Birincil Kaynak & arXiv HTML Figür Araştırması
      console.log("  [a/5] Kerem birincil kaynağı ve figürleri tarıyor...");
      const dossier = await researchTopic({
        title: existingTitle,
        url: sourceUrl,
        source_name: sourceName,
        summary: asStr(row.summary_simple ?? row.summary),
        beat,
      });

      if (
        dossier.killedByInsufficientSources ||
        dossier.totalVerifiedChars < KEREM_MIN_VERIFIED_CHARS
      ) {
        console.warn(
          `  → ATLANDI: Kerem doğrulaması yetersiz (${dossier.totalVerifiedChars} < ${KEREM_MIN_VERIFIED_CHARS} krk). Mevcut canlı makale korundu.`
        );
        skippedCount += 1;
        continue;
      }

      console.log(
        `  ✓ Kerem Dossier hazır (${dossier.totalVerifiedChars} krk, ${
          (dossier.box5_official_media ?? []).length
        } resmi görsel)`
      );

      // İç link adayları
      let internalLinks: Array<{ title: string; slug: string; summary: string; similarity: number }> =
        [];
      try {
        internalLinks = (
          await getInternalLinkCandidates(
            beat,
            `${existingTitle} ${asStr(row.summary_simple)}`,
            articleId
          )
        )
          .filter((l) => l.slug !== articleSlug)
          .slice(0, 3);
      } catch {
        internalLinks = [];
      }
      const internalLinksText =
        internalLinks.length > 0
          ? internalLinks
              .map((l, idx) => `${idx + 1}) [${l.title}](/nabiz/${l.slug}) — ${l.summary.slice(0, 120)}`)
              .join("\n")
          : "Uygun iç link adayı yok; uydurma iç link verme.";

      // (b) Masa Yazarı (Claude Sonnet 5)
      console.log(
        `  [b/5] ${BEAT_DESCRIPTORS[beat].defaultReporterName} (writer katmanı) çift modlu makaleyi yeniden yazıyor...`
      );
      let written = await generateUpgradedDraft({
        row,
        beat,
        dossier,
        internalLinksText,
      });

      // (c) Arda (T1-T2) + Kaan (K1-K6, 450+ kelime & klişe kapısı) + maks 1 cerrahi revizyon
      console.log("  [c/5] Arda (T1–T2) ve Kaan (K1–K6) denetliyor...");
      let gate = await runArdaAndKaanGate({
        draft: written.draft,
        beat,
        dossier,
        internalLinksCount: internalLinks.length,
      });
      let revisionUsed = 0;

      if (!gate.approved) {
        console.warn(
          `  ! İlk tur onaylanmadı (${gate.scorecard}). 1 cerrahi revizyon uygulanıyor...`
        );
        revisionUsed = 1;
        written = await generateUpgradedDraft({
          row,
          beat,
          dossier,
          internalLinksText,
          previousDraft: written.draft,
          failedChecks: gate.failedChecks,
        });
        gate = await runArdaAndKaanGate({
          draft: written.draft,
          beat,
          dossier,
          internalLinksCount: internalLinks.length,
        });
      }

      if (!gate.approved) {
        console.warn(
          `  → ATLANDI: Revizyon sonrası da onay çıkmadı (${gate.scorecard}). Canlı makale BOZULMADAN korundu.`
        );
        skippedCount += 1;
        continue;
      }

      const finalDraft = gate.finalDraft;
      console.log(
        `  ✓ ONAYLANDI (${gate.decision} | ${gate.scorecard} | Sade=${countWords(
          finalDraft.content
        )}w, Derin=${countWords(finalDraft.technical_content)}w)`
      );

      // (d) İpek Kapak Kontrolü & Gerekirse Yükseltme
      console.log("  [d/5] İpek kapak görseli kontrol ediliyor...");
      const coverResult = await resolveCoverUpgrade({
        supabase,
        slug: articleSlug,
        beat,
        draft: finalDraft,
        dossier,
        existingCoverImage: asStr(row.cover_image),
        existingCoverCaption: asStr(row.cover_caption),
        dryRun,
      });
      console.log(`  ✓ Kapak: ${coverResult.method}`);

      // (e) Yalnızca içerik, kapak ve agent_meta güncelle (id, slug, published_at, views, x_posted_at, x_tweet_id DOKUNULMAZ!)
      const nowIso = new Date().toISOString();
      const existingSimpleObj = asRecord(row.simple) ?? {};
      const existingTechObj = asRecord(row.technical) ?? {};
      const nextAgentMeta: Record<string, unknown> = {
        ...existingMeta,
        compiledBy: `${written.authorName} • SüperZeka.club`,
        beat,
        sourceCount: Math.max(1, dossier.fetchedPrimaryUrls.length),
        sources: dossier.box4_primary_links
          .slice(0, 6)
          .map((l) => `${l.label} (${l.url})`),
        verifiedAt: "Editoryal doğrulama tamamlandı",
        author: {
          ...(asRecord(existingMeta.author) ?? {}),
          slug: written.reporterSlug,
          name: written.authorName,
          role: BEAT_DESCRIPTORS[beat].defaultReporterRole,
          desk: BEAT_DESCRIPTORS[beat].deskLabel,
        },
        research_dossier: dossier,
        arda_fact_check: {
          ...gate.arda,
          checkedBy: "Arda",
          revisionCount: revisionUsed,
          checkedAt: nowIso,
        },
        editorial_gate: {
          decision: gate.decision,
          scorecard: gate.scorecard,
          arda: gate.arda,
          kaan: {
            K1_layer_separation: gate.kaan.K1_layer_separation,
            K2_simple_structure_jargon: gate.kaan.K2_simple_structure_jargon,
            K3_cliche_hygiene: gate.kaan.K3_cliche_hygiene,
            K4_desk_fingerprint: gate.kaan.K4_desk_fingerprint,
            K5_concrete_critique: gate.kaan.K5_concrete_critique,
            K6_seo_packaging: gate.kaan.K6_seo_packaging,
          },
          revisionCount: revisionUsed,
          reviewedBy: "Kaan",
          reviewedAt: nowIso,
        },
        upgraded_v2: true,
        upgraded_v2_at: nowIso,
        upgraded_writer_model: written.usedModel,
        upgraded_cover_method: coverResult.method,
      };

      if (dryRun) {
        console.log(
          `  [e/5] DRY_RUN: Veritabanına yazılmadı. Yeni başlık: "${finalDraft.title}"`
        );
        upgradedCount += 1;
        continue;
      }

      console.log("  [e/5] Yalnızca içerik + kapak + agent_meta güncelleniyor (SEO/X kolonları korunur)...");
      const { error: updateErr } = await safeAdminUpdate(supabase, "articles", articleId, {
        title: finalDraft.title,
        summary_simple: finalDraft.summary_simple,
        one_liner: finalDraft.one_liner,
        daily_impact: finalDraft.daily_impact,
        content: finalDraft.content,
        technical_summary: finalDraft.technical_summary,
        technical_content: finalDraft.technical_content,
        technical_bullets: finalDraft.technical_bullets,
        verdict: finalDraft.verdict,
        cover_image: coverResult.coverImage,
        cover_caption: coverResult.coverCaption,
        simple: {
          ...existingSimpleObj,
          tldr: finalDraft.one_liner,
          dailyImpact: finalDraft.daily_impact,
          paragraphs: splitParagraphs(finalDraft.content),
        },
        technical: {
          ...existingTechObj,
          executiveSummary: finalDraft.technical_summary,
          deepAnalysis: finalDraft.technical_content,
          architectureNotes: finalDraft.technical_bullets,
          builderVerdict: finalDraft.verdict,
        },
        agent_meta: nextAgentMeta,
      });

      if (updateErr) {
        console.error(`  ✗ DB güncelleme hatası (${articleSlug}): ${updateErr.message}`);
        skippedCount += 1;
        continue;
      }

      console.log(`  ✓ YÜKSELTİLDİ: /nabiz/${articleSlug} (upgraded_v2 = true)`);
      upgradedCount += 1;
    } catch (err) {
      console.error(
        `  ✗ Beklenmeyen hata (${articleSlug}) — canlı makale korundu:`,
        err instanceof Error ? err.message : err
      );
      skippedCount += 1;
    }
  }

  console.log(
    `\n=============================================================\n[upgrade-legacy] ÖZET (${
      dryRun ? "DRY_RUN" : "LIVE"
    }) — Yükseltilen: ${upgradedCount} | Atlanan/Korunan: ${skippedCount} | Toplam: ${
      candidates.length
    }\n=============================================================\n`
  );
}

main().catch((err) => {
  console.error("[upgrade-legacy] KRİTİK HATA:", err instanceof Error ? err.message : err);
  process.exit(1);
});
