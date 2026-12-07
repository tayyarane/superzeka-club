import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { runTaskLLM } from "../src/lib/ai-router";
import { safeAdminInsert } from "../src/lib/admin-db";
import {
  buildArticleCoverPrompt,
  extensionForMimeType,
  generateImageWithIpek,
  uploadImageToSupabaseStorage,
} from "../src/lib/ai/image-gen";
import { slugifyTr } from "../src/lib/slugify";
import type { WorkshopTrack } from "../src/types/content";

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
  topic: string;
  track: WorkshopTrack;
  trackExplicit: boolean;
  help: boolean;
} {
  let topic = "";
  let rawTrack = "";
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--topic" && argv[i + 1]) {
      topic = argv[++i].trim();
    } else if (arg.startsWith("--topic=")) {
      topic = arg.slice("--topic=".length).trim();
    } else if (arg === "--track" && argv[i + 1]) {
      rawTrack = argv[++i].trim();
    } else if (arg.startsWith("--track=")) {
      rawTrack = arg.slice("--track=".length).trim();
    }
  }

  const normalized = rawTrack.toLocaleLowerCase("tr-TR");
  const trackExplicit = Boolean(normalized && normalized !== "auto");
  const track: WorkshopTrack =
    normalized.includes("üretim") || normalized.includes("uretim")
      ? "Üretim Masası"
      : "Günlük Hayat";

  return { topic, track, trackExplicit, help };
}

function printUsage(): void {
  console.log(`
SüperZeka.club — 02 Atölye Uygulamalı Türkçe Rehber Üretim Motoru

Kullanım:
  npm run newsroom:workshop -- --topic "<REHBER KONUSU | auto>" --track "Günlük Hayat"

Parametreler:
  --topic  (opsiyonel, varsayılan: "auto") Konu verilmezse veya "auto" ise son 7 günün popüler AI haber ve araçlarından otomatik pratik konu seçilir
  --track  (opsiyonel, varsayılan: "auto") "Günlük Hayat" | "Üretim Masası" | "auto"

Akış:
  1) --topic boş veya "auto" ise son 7 günün popüler Nabız haberleri + Dizin araçlarından taze bir Atölye konusu seçilir
  2) Claude Sonnet 5 (writer katmanı) ile sıfır çeviri kokusu, adım adım uygulamalı Türkçe rehber + kopyalanabilir Türkçe promptlar
  3) İpek görsel motoru ile 16:9 sıcak İsviçre dergi estetiğinde yazısız kapak görseli
  4) Supabase \`articles\` tablosuna \`section = 'atolye'\`, \`status = 'draft'\` olarak kayıt (X'e paylaşılmaz)
`);
}

const AutoWorkshopTopicSchema = z.object({
  topic: z.string().min(12),
  track: z.enum(["Günlük Hayat", "Üretim Masası"]),
  rationale: z.string().min(8).optional(),
});

const FALLBACK_AUTO_TOPICS: Array<{ topic: string; track: WorkshopTrack }> = [
  {
    topic: "Ollama ve Qwen 3 ile Kendi Bilgisayarında İnternetsiz PDF & Sözleşme Asistanı Kurma",
    track: "Üretim Masası",
  },
  {
    topic: "NotebookLM ile Ders Notları, Uzun Raporlar ve Toplantı Kayıtlarından 5 Dakikada Çalışma Rehberi Çıkarma",
    track: "Günlük Hayat",
  },
  {
    topic: "Ücretsiz AI Modelleriyle Aylık Ev Bütçesi, Market Listesi ve Harcama Takip Tablosu Oluşturma",
    track: "Günlük Hayat",
  },
  {
    topic: "Claude veya Cursor ile Kod Bilmeden Tek Hafta Sonunda Kişisel Mini Web Aracı Yayınlama",
    track: "Üretim Masası",
  },
];

async function pickAutoWorkshopTopic(
  supabase: SupabaseClient,
  preferredTrack?: WorkshopTrack
): Promise<{ topic: string; track: WorkshopTrack; rationale: string }> {
  const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [recentNewsRes, topToolsRes, existingWorkshopsRes] = await Promise.all([
    supabase
      .from("articles")
      .select("title, summary_simple, category, views_count, published_at")
      .eq("section", "nabiz")
      .eq("status", "published")
      .gte("published_at", sevenDaysAgoIso)
      .order("views_count", { ascending: false })
      .limit(8),
    supabase
      .from("tools")
      .select("name, maker, tagline, pricing, is_open_weights")
      .eq("status", "published")
      .order("turkish_score", { ascending: false })
      .limit(10),
    supabase
      .from("articles")
      .select("title")
      .eq("section", "atolye")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const newsLines = ((recentNewsRes.data ?? []) as Array<Record<string, unknown>>)
    .map((r, i) => `${i + 1}. ${String(r.title ?? "").trim()} (${String(r.category ?? "AI")})`)
    .filter(Boolean);

  const toolLines = ((topToolsRes.data ?? []) as Array<Record<string, unknown>>)
    .map(
      (t, i) =>
        `${i + 1}. ${String(t.name ?? "").trim()} (${String(t.pricing ?? "Freemium")}${
          t.is_open_weights ? ", Açık Ağırlık" : ""
        }) — ${String(t.tagline ?? "").trim()}`
    )
    .filter(Boolean);

  const existingTitles = ((existingWorkshopsRes.data ?? []) as Array<Record<string, unknown>>)
    .map((w) => String(w.title ?? "").trim())
    .filter(Boolean);

  try {
    const pickPrompt = [
      "Son 7 günün popüler yapay zeka gelişmelerinden ve araçlarından ilham alarak SüperZeka.club '02 Atölye' bölümü için TEK BİR somut, hemen uygulanabilir Türkçe atölye konusu seç.",
      preferredTrack
        ? `TERCİH EDİLEN KULVAR: ${preferredTrack}`
        : "KULVAR SEÇİMİ: Okurların bu hafta en çok işine yarayacak kulvarı seç ('Günlük Hayat' veya 'Üretim Masası').",
      "",
      "SON 7 GÜNÜN POPÜLER NABIZ HABERLERİ:",
      newsLines.length > 0 ? newsLines.join("\n") : "(Veri yok — güncel pratik AI araçlarına odaklan)",
      "",
      "ÖNE ÇIKAN DİZİN ARAÇLARI:",
      toolLines.length > 0 ? toolLines.join("\n") : "Qwen 3, Gemma 3, NotebookLM, Claude, Cursor, Ollama",
      "",
      "DAHA ÖNCE YAZILMIŞ ATÖLYELER (BUNLARI TEKRAR ETME):",
      existingTitles.length > 0 ? existingTitles.map((t) => `- ${t}`).join("\n") : "(Henüz yok)",
      "",
      "JSON FORMATI (yalnızca geçerli JSON dön):",
      '{ "topic": "Somut, tıklanabilir, 10 dakikada uygulanabilir Türkçe atölye konusu", "track": "Günlük Hayat veya Üretim Masası", "rationale": "Neden bu hafta seçildi (1 cümle)" }',
    ].join("\n");

    const llm = await runTaskLLM<z.infer<typeof AutoWorkshopTopicSchema>>({
      tier: "fast",
      agentSlug: "kaan",
      userPrompt: pickPrompt,
      fallbackSystemPrompt:
        "Sen SüperZeka.club Atölye Editörüsün. Türkiye'deki okurların bugün hemen açıp 10 dakikada uygulayabileceği, sıfır teori, yüksek pratik değerli atölye konuları seçersin. Sadece geçerli JSON döndür.",
      jsonMode: true,
      temperature: 0.55,
      maxOutputTokens: 600,
      schema: AutoWorkshopTopicSchema,
    });

    if (llm.data?.topic) {
      return {
        topic: llm.data.topic.trim(),
        track: preferredTrack ?? llm.data.track,
        rationale: llm.data.rationale?.trim() || "Son 7 günün trendlerinden otomatik seçildi.",
      };
    }
  } catch (err) {
    console.warn(
      "[Atölye Motoru] Otomatik konu seçici LLM hatası, yedek havuza geçiliyor:",
      err instanceof Error ? err.message : err
    );
  }

  const normalizedExisting = existingTitles.map((t) => t.toLocaleLowerCase("tr-TR"));
  const freshFallback =
    FALLBACK_AUTO_TOPICS.find(
      (cand) =>
        (!preferredTrack || cand.track === preferredTrack) &&
        !normalizedExisting.some((e) => e.includes(cand.topic.slice(0, 24).toLocaleLowerCase("tr-TR")))
    ) ?? FALLBACK_AUTO_TOPICS[new Date().getDate() % FALLBACK_AUTO_TOPICS.length];

  return {
    topic: freshFallback.topic,
    track: preferredTrack ?? freshFallback.track,
    rationale: "Yedek pratik Atölye konu havuzundan otomatik seçildi.",
  };
}

const WorkshopDraftSchema = z.object({
  title: z.string().min(8),
  subtitle: z.string().min(15),
  difficulty: z.enum(["Başlangıç", "Orta", "İleri"]).default("Başlangıç"),
  duration: z.string().min(3).default("10 Dakika"),
  tools_needed: z.array(z.string().min(1)).min(1).max(6),
  tags: z.array(z.string().min(1)).min(2).max(6),
  cover_caption: z.string().min(10),
  simple: z.object({
    tldr: z.string().min(20),
    daily_impact: z.string().min(20),
    paragraphs: z.array(z.string().min(40)).min(4).max(7),
    try_in_30_seconds: z.object({
      title: z.string().min(6),
      steps: z.array(z.string().min(12)).min(3).max(6),
      starter_prompt: z.string().min(30),
    }),
    key_takeaways: z.array(z.string().min(10)).min(3).max(5),
  }),
  technical: z.object({
    executive_summary: z.string().min(30),
    deep_analysis: z.string().min(400),
    architecture_notes: z.array(z.string().min(12)).min(3).max(6),
    specs: z
      .array(
        z.object({
          label: z.string().min(2),
          value: z.string().min(2),
        })
      )
      .min(3)
      .max(6),
    cost_and_api_analysis: z.string().min(20),
    prompt_or_workflow_example: z.object({
      label: z.string().min(4),
      language: z.string().min(2).default("text"),
      snippet: z.string().min(40),
    }),
    builder_verdict: z.string().min(20),
  }),
  discussion_prompt: z.string().min(15),
});

type WorkshopDraft = z.infer<typeof WorkshopDraftSchema>;

function createAdminSupabaseFromEnv(): SupabaseClient {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortam değişkenleri tanımlı olmalıdır."
    );
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function buildWorkshopSystemPrompt(track: WorkshopTrack): string {
  const trackStyle =
    track === "Üretim Masası"
      ? "Hedef kitle: Tek başına ürün çıkaran genç üreticiler, bağımsız geliştiriciler ve teknik ekipler. Gerçek iş akışı, otomasyon adımları, araç zinciri ve yeniden kullanılabilir Türkçe sistem promptları ver."
      : "Hedef kitle: Teknik geçmişi olmayan ama yapay zekayı günlük işinde, evinde veya eğitiminde hemen kullanmak isteyen okurlar. Jargonsuz, sıcak, uygulanabilir ve somut günlük örneklerle anlat.";

  return [
    "Sen SüperZeka.club'ın '02 Atölye' Kıdemli Uygulamalı Rehber Editörüsün.",
    trackStyle,
    "DİL VE ÜSLUP ANAYASASI:",
    "- Sıfır çeviri kokusu: İngilizce kalıpların birebir çevirisi ('hızla değişen dünyada', 'yeni bir dönem', 'çığır açan', 'oyun değiştirici', 'devrim niteliğinde', 'form faktörü') KESİNLİKLE YASAKTIR.",
    "- Doğal, net, doğrudan uygulatıcı Türkçe kullan. Her adım somut fiille başlasın.",
    "- Kopyalanabilir Türkçe promptlarda kullanıcının dolduracağı yerleri [KÖŞELİ PARANTEZ] ile açıkça işaretle.",
    "- Sade Anlatım katmanı 3–5 dakikada hemen sonuç aldırsın; Derin Analiz katmanı en az 500–800 kelimeyle ileri seviye otomasyon, kenar durumları (edge-case), maliyet/limit kıyaslaması ve tam çalışan ikinci bir gelişmiş Türkçe prompt/şablon sunsun.",
    "- Çıktıyı SADECE istenen geçerli JSON nesnesi olarak döndür; markdown kod çiti veya ek açıklama yazma.",
  ].join("\n");
}

function buildWorkshopUserPrompt(topic: string, track: WorkshopTrack): string {
  return `Aşağıdaki konu için eksiksiz, adım adım uygulamalı bir SüperZeka.club "02 Atölye" rehberi üret.

KONU: ${topic}
ATÖLYE KULVARI: ${track}

Aşağıdaki JSON şemasına birebir uy (tüm metinler doğal, akıcı ve sıfır çeviri kokulu Türkçe olmalı):
{
  "title": "Merak uyandıran, somut fayda vadeden Türkçe rehber başlığı (klişesiz, 45-78 karakter)",
  "subtitle": "Okurun bu rehberin sonunda ne elde edeceğini 1-2 cümlede özetleyen spot",
  "difficulty": "Başlangıç | Orta | İleri",
  "duration": "Örn: 8 Dakika veya 20 Dakika",
  "tools_needed": ["Ücretsiz veya erişilebilir 2-5 araç adı"],
  "tags": ["3-5 net Türkçe etiket"],
  "cover_caption": "ATY — Konuyu özetleyen tek cümlelik editoryal kapak altyazısı",
  "simple": {
    "tldr": "Rehberin en hızlı 2 cümlelik özeti",
    "daily_impact": "Bu iş akışı günlük hayatta / üretimde hangi somut zamanı veya zahmeti kurtarır?",
    "paragraphs": [
      "Adım adım uygulama anlatımı — en az 4, en fazla 6 dolu ve net paragraf (hazırlık, uygulama, kontrol ve ince ayar)"
    ],
    "try_in_30_seconds": {
      "title": "Hemen 30 Saniyede Dene",
      "steps": [
        "1. somut adım",
        "2. somut adım",
        "3. somut adım",
        "4. somut adım"
      ],
      "starter_prompt": "Doğrudan kopyalanıp yapıştırılacak, [DEĞİŞKEN] yer tutuculu çalışan Türkçe başlangıç promptu"
    },
    "key_takeaways": [
      "En kritik 3-4 pratik çıkarım"
    ]
  },
  "technical": {
    "executive_summary": "İleri seviye iş akışının 2-3 cümlelik özet değerlendirmesi",
    "deep_analysis": "En az 500 kelimelik Markdown analiz: ### alt başlıklar, araç/model karşılaştırması, sık yapılan hatalar, gizlilik/veri hijyeni notları ve adım adım ileri otomasyon kurgusu",
    "architecture_notes": [
      "3-5 somut iş akışı / prompt mühendisliği notu"
    ],
    "specs": [
      { "label": "Tahmini Süre", "value": "..." },
      { "label": "Önerilen Model", "value": "..." },
      { "label": "Maliyet Profili", "value": "..." },
      { "label": "Zorluk", "value": "..." }
    ],
    "cost_and_api_analysis": "Ücretsiz katman limitleri ve API/Pro maliyet dengesi",
    "prompt_or_workflow_example": {
      "label": "Gelişmiş Kopyalanabilir Türkçe Sistem Promptu / Şablon",
      "language": "text",
      "snippet": "Üretim seviyesinde, yapılandırılmış, doğrudan kopyalanıp kullanılabilecek tam Türkçe sistem promptu veya iş akışı şablonu"
    },
    "builder_verdict": "Editörün net tavsiyesi: kimler için ideal, nerede dikkat edilmeli?"
  },
  "discussion_prompt": "Makale altındaki Ajan Kıvılcımı tartışması için okurları kendi deneyimini paylaşmaya davet eden tek soruluk Türkçe tartışma kıvılcımı"
}`;
}

async function main(): Promise<void> {
  loadLocalEnvIfPresent();
  const parsedArgs = parseCliArgs(process.argv.slice(2));

  if (parsedArgs.help) {
    printUsage();
    return;
  }

  const supabase = createAdminSupabaseFromEnv();
  const isAutoTopic =
    !parsedArgs.topic || parsedArgs.topic.toLocaleLowerCase("tr-TR") === "auto";

  let topic = parsedArgs.topic;
  let track: WorkshopTrack = parsedArgs.track;

  if (isAutoTopic) {
    console.log(
      `\n[Atölye Motoru] Otomatik konu seçimi (auto) başlatılıyor — son 7 günün haberleri ve Dizin araçları taranıyor...`
    );
    const autoPicked = await pickAutoWorkshopTopic(
      supabase,
      parsedArgs.trackExplicit ? parsedArgs.track : undefined
    );
    topic = autoPicked.topic;
    track = autoPicked.track;
    console.log(`  ✓ Seçilen Konu : ${topic}`);
    console.log(`  ✓ Seçilen Kulvar: ${track}`);
    console.log(`  ✓ Gerekçe      : ${autoPicked.rationale}`);
  }

  console.log(`\n[Atölye Motoru] Başlatılıyor...`);
  console.log(`  Konu  : ${topic}`);
  console.log(`  Kulvar: ${track}`);

  const agentSlug = track === "Üretim Masası" ? "defne" : "mert";
  const beatKey = track === "Üretim Masası" ? "models_code" : "media_prod";

  // 1) Claude Sonnet 5 (writer katmanı) ile uygulamalı Türkçe Atölye rehberi üret
  console.log(`\n[1/3] Claude Sonnet 5 (writer katmanı) rehberi yazıyor...`);
  const llmResult = await runTaskLLM<WorkshopDraft>({
    tier: "writer",
    agentSlug,
    userPrompt: buildWorkshopUserPrompt(topic, track),
    fallbackSystemPrompt: buildWorkshopSystemPrompt(track),
    jsonMode: true,
    temperature: 0.45,
    maxOutputTokens: 8192,
    schema: WorkshopDraftSchema,
  });

  if (!llmResult.data) {
    throw new Error("Atölye rehberi JSON şemasına uygun şekilde ayrıştırılamadı.");
  }

  const draft = llmResult.data;
  console.log(
    `  ✓ Rehber üretildi | Model: ${llmResult.usedModel} (${llmResult.usedProvider}) | Süre: ${llmResult.durationMs} ms`
  );
  console.log(`  ✓ Başlık: ${draft.title}`);

  // Benzersiz slug oluştur
  const baseSlug = slugifyTr(draft.title) || `atolye-${Date.now()}`;
  let uniqueSlug = baseSlug;
  const { data: existingSlug } = await supabase
    .from("articles")
    .select("id")
    .eq("slug", uniqueSlug)
    .maybeSingle();
  if (existingSlug) {
    uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  }

  // 2) İpek kapak motoru ile 16:9 sıcak İsviçre dergi kapağı üret
  let coverImage = "/images/editorial-agents.jpg";
  let coverModelNote = "fallback";
  console.log(`\n[2/3] İpek görsel motoru 16:9 Atölye kapağı üretiyor...`);
  try {
    const coverPrompt = buildArticleCoverPrompt({
      title: draft.title,
      summary: draft.subtitle,
      beat: beatKey,
      deskLabel: `Atölye • ${track}`,
    });
    const generated = await generateImageWithIpek({
      prompt: coverPrompt,
      aspectRatio: "16:9",
    });
    const ext = extensionForMimeType(generated.mimeType);
    const storagePath = `workshops/${uniqueSlug}-${Date.now()}.${ext}`;
    const uploaded = await uploadImageToSupabaseStorage(supabase, {
      path: storagePath,
      bytes: generated.bytes,
      mimeType: generated.mimeType,
    });
    coverImage = uploaded.publicUrl;
    coverModelNote = `${generated.usedProvider}/${generated.usedModel}`;
    console.log(`  ✓ İpek kapak yüklendi: ${coverImage} (${coverModelNote})`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`  ! İpek kapak üretilemedi, güvenli yedek kapak kullanılacak: ${msg}`);
  }

  // 3) Supabase `articles` tablosuna `section = 'atolye'`, `status = 'draft'` kaydet (X'e paylaşılmaz)
  console.log(`\n[3/3] Supabase articles tablosuna taslak (draft) olarak kaydediliyor...`);
  const wordCount = [
    ...draft.simple.paragraphs,
    draft.technical.deep_analysis,
  ]
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
  const readTimeMinutes = Math.max(4, Math.min(18, Math.round(wordCount / 180)));

  const editionCode = `ATY-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}`;
  const authorName = track === "Üretim Masası" ? "Defne" : "Mert";
  const authorRole =
    track === "Üretim Masası"
      ? "Atölye • Üretim Masası"
      : "Atölye • Günlük Hayat";

  const { data: created, error: insertErr } = await safeAdminInsert(
    supabase,
    "articles",
    {
      slug: uniqueSlug,
      edition_code: editionCode,
      section: "atolye",
      status: "draft",
      title: draft.title,
      subtitle: draft.subtitle,
      summary: draft.subtitle,
      summary_simple: draft.subtitle,
      one_liner: draft.simple.tldr,
      daily_impact: draft.simple.daily_impact,
      category: track,
      track,
      beat: beatKey,
      audience: track === "Üretim Masası" ? "genc" : "herkes",
      audience_badge:
        track === "Üretim Masası" ? "Üretim Masası" : "Herkes İçin",
      difficulty: draft.difficulty,
      duration: draft.duration,
      tools_needed: draft.tools_needed,
      tags: draft.tags,
      read_time_minutes: readTimeMinutes,
      cover_image: coverImage,
      cover_caption: draft.cover_caption,
      simple_content: draft.simple.paragraphs.join("\n\n"),
      content: draft.simple.paragraphs.join("\n\n"),
      technical_summary: draft.technical.executive_summary,
      technical_content: draft.technical.deep_analysis,
      technical_bullets: draft.technical.architecture_notes,
      code_snippet: draft.technical.prompt_or_workflow_example.snippet,
      verdict: draft.technical.builder_verdict,
      discussion_prompt: draft.discussion_prompt,
      agent_meta: {
        compiledBy: `${authorName} • SüperZeka Atölye`,
        sourceCount: 1,
        sources: ["SüperZeka.club Uygulamalı Atölye Masası"],
        verifiedAt: "Editoryal doğrulama tamamlandı",
        xHandle: "@SuperZekaClub",
        xSummary: "",
        track,
        difficulty: draft.difficulty,
        duration: draft.duration,
        toolsNeeded: draft.tools_needed,
        writerModel: llmResult.usedModel,
        coverModel: coverModelNote,
        author: {
          slug: agentSlug,
          name: authorName,
          role: authorRole,
          desk: track,
        },
      },
      simple: {
        tldr: draft.simple.tldr,
        dailyImpact: draft.simple.daily_impact,
        paragraphs: draft.simple.paragraphs,
        tryIn30Seconds: {
          title: draft.simple.try_in_30_seconds.title,
          steps: draft.simple.try_in_30_seconds.steps,
          starterPrompt: draft.simple.try_in_30_seconds.starter_prompt,
        },
        keyTakeaways: draft.simple.key_takeaways,
      },
      technical: {
        executiveSummary: draft.technical.executive_summary,
        deepAnalysis: draft.technical.deep_analysis,
        architectureNotes: draft.technical.architecture_notes,
        specs: draft.technical.specs,
        costAndApiAnalysis: draft.technical.cost_and_api_analysis,
        codeOrPromptExample: {
          label: draft.technical.prompt_or_workflow_example.label,
          language: draft.technical.prompt_or_workflow_example.language,
          snippet: draft.technical.prompt_or_workflow_example.snippet,
        },
        builderVerdict: draft.technical.builder_verdict,
      },
      spark: {
        question: draft.discussion_prompt,
        contextHint: "SüperZeka Atölye • Sabitlenmiş Tartışma Sorusu",
        promptTag: track.toLocaleUpperCase("tr-TR"),
        initialComments: [],
      },
    }
  );

  if (insertErr || !created) {
    throw new Error(
      `Atölye taslağı Supabase'e kaydedilemedi: ${insertErr?.message ?? "Bilinmeyen hata"}`
    );
  }

  const createdId = String((created as Record<string, unknown>).id ?? "");
  console.log(`\n=============================================================`);
  console.log(`✓ ATÖLYE TASLAĞI HAZIR (X'e paylaşılmadı, status = 'draft')`);
  console.log(`  ID     : ${createdId}`);
  console.log(`  Slug   : ${uniqueSlug}`);
  console.log(`  Section: atolye`);
  console.log(`  Kulvar : ${track}`);
  console.log(`  Başlık : ${draft.title}`);
  console.log(`  Model  : ${llmResult.usedModel}`);
  console.log(`  Kapak  : ${coverImage}`);
  console.log(`  Yayın  : /admin → Yazılar sekmesinden inceleyip yayınlayın`);
  console.log(`=============================================================\n`);
}

main().catch((err) => {
  console.error(
    "[Atölye Motoru] KRİTİK HATA:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
