import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import type { AtolyeReelProps, AtolyeReelStep } from "../src/types";

const STUDIO_DIR = path.resolve(__dirname, "..");
const ROOT_DIR = path.resolve(STUDIO_DIR, "..");
const OUT_DIR = path.join(STUDIO_DIR, "out");

function loadRootEnvIfPresent(): void {
  const envPath = path.join(ROOT_DIR, ".env.local");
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

function parseCliArgs(argv: string[]): { slug: string; help: boolean } {
  let slug = process.env.REEL_SLUG?.trim() ?? "";
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--slug" && argv[i + 1]) {
      slug = argv[++i].trim();
    } else if (arg.startsWith("--slug=")) {
      slug = arg.slice("--slug=".length).trim();
    }
  }

  return { slug, help };
}

function printUsage(): void {
  console.log(`
SüperZeka.club — 02 Atölye 60 sn Dikey Video Fabrikası (Remotion 9:16)

Kullanım:
  npm run render:atolye -- --slug "<ATOLYE_SLUG>"

Akış:
  1) Supabase \`articles\` tablosundan ilgili Atölye rehberini çeker.
  2) \`gemini-2.5-flash\` ile 5 sahneli sıkı Türkçe video senaryosu JSON'una çevirir.
  3) Opsiyonel Türkçe seslendirme varsa ekler; yoksa sessiz kinetik altyazılı devam eder.
  4) \`npx remotion render\` ile \`video-studio/out/<slug>.mp4\` (1080×1920, 30fps) üretir.
`);
}

type DbRow = Record<string, unknown>;

function asStr(val: unknown, fallback = ""): string {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : fallback;
}

function asRecord(val: unknown): DbRow | null {
  return val && typeof val === "object" && !Array.isArray(val) ? (val as DbRow) : null;
}

function asStringList(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim());
}

function trimClean(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`;
}

function buildFallbackReelProps(row: DbRow, slug: string): AtolyeReelProps {
  const simple = asRecord(row.simple);
  const try30 = asRecord(simple?.tryIn30Seconds);
  const technical = asRecord(row.technical);
  const codeEx = asRecord(technical?.codeOrPromptExample);
  const meta = asRecord(row.agent_meta);

  const title = asStr(row.title, "SüperZeka Atölye Rehberi");
  const subtitle = asStr(
    row.summary_simple ?? row.subtitle ?? simple?.tldr ?? row.summary,
    "Adım adım uygulamalı Türkçe yapay zeka rehberi."
  );
  const track = asStr(row.track ?? meta?.track ?? row.category, "Günlük Hayat");

  const rawSteps = [
    ...asStringList(try30?.steps),
    ...asStringList(simple?.keyTakeaways),
    ...asStringList(simple?.paragraphs),
  ];

  const starterPrompt = asStr(
    try30?.starterPrompt ?? codeEx?.snippet ?? row.code_snippet,
    "Bana bu işi 3 net adımda, jargonsuz Türkçe ile ve doğrudan uygulanabilir tablo halinde çıkar."
  );

  const makeStep = (idx: 0 | 1 | 2): AtolyeReelStep => {
    const num = (idx === 0 ? "01" : idx === 1 ? "02" : "03") as "01" | "02" | "03";
    const defaultTitles = [
      "Hedefi ve Çıktıyı Netleştir",
      "Türkçe Promptu Uygula",
      "Sonucu Doğrula ve Kaydet",
    ];
    const sourceLine = rawSteps[idx] ?? subtitle;
    return {
      stepNumber: num,
      title: trimClean(defaultTitles[idx], 46),
      detail: trimClean(sourceLine, 135),
      promptPreview: trimClean(
        idx === 1 ? starterPrompt : rawSteps[idx] ?? starterPrompt,
        140
      ),
      captionLine: `Adım ${num} • ${trimClean(defaultTitles[idx], 48)}`,
    };
  };

  return {
    slug,
    track,
    durationLabel: asStr(row.duration ?? meta?.duration, "60 SANİYE"),
    hookBadge: "02 ATÖLYE • 60 SANİYEDE ÖĞREN",
    hookHeadline: trimClean(title, 78),
    hookSubline: trimClean(subtitle, 115),
    steps: [makeStep(0), makeStep(1), makeStep(2)],
    ctaUrl: "SüperZeka.club/atolye",
    ctaHeadline: "Tam Rehber ve Hazır Promptlar Sitede",
    ctaSubline: "100+ birincil kaynak • Sıfır gürültü • Türkçe AI Atölyesi",
  };
}

async function generateScriptWithGemini(
  row: DbRow,
  slug: string,
  fallback: AtolyeReelProps
): Promise<AtolyeReelProps> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.warn("[Video Studio] GEMINI_API_KEY tanımlı değil; deterministik senaryo kullanılıyor.");
    return fallback;
  }

  const simple = asRecord(row.simple);
  const try30 = asRecord(simple?.tryIn30Seconds);
  const technical = asRecord(row.technical);
  const codeEx = asRecord(technical?.codeOrPromptExample);

  const sourceContext = [
    `Başlık: ${asStr(row.title)}`,
    `Özet: ${asStr(row.summary_simple ?? row.subtitle ?? simple?.tldr)}`,
    `Kulvar: ${fallback.track}`,
    `Paragraflar: ${asStringList(simple?.paragraphs).join(" | ").slice(0, 1800)}`,
    `30 Saniye Adımları: ${asStringList(try30?.steps).join(" | ")}`,
    `Başlangıç Promptu: ${asStr(try30?.starterPrompt).slice(0, 600)}`,
    `Gelişmiş Prompt/Örnek: ${asStr(codeEx?.snippet ?? row.code_snippet).slice(0, 600)}`,
  ].join("\n");

  const prompt = `Sen SüperZeka.club dikey video (Reels / Shorts / TikTok) senaryo editörüsün.
Aşağıdaki Türkçe Atölye rehberini 1080x1920 dikey, 50 saniyelik, 5 sahneli sıkı kinetik video JSON'una dönüştür.

KURALLAR:
- Sıfır çeviri kokusu, sıfır klişe ("yeni bir dönem", "çığır açan", "oyun değiştirici", "devrim niteliğinde" YASAK).
- Kısa, net, ekranda 2 saniyede okunabilir Türkçe cümleler yaz.
- Her adım için kopyalanabilir gerçek bir kısa Türkçe prompt önizlemesi ver (maks 130 karakter).
- Yalnızca geçerli JSON döndür:
{
  "hookHeadline": "Maks 72 karakter, yüksek merak uyandıran somut Türkçe kanca başlık",
  "hookSubline": "Maks 105 karakter, videonun somut vaadi",
  "steps": [
    {
      "stepNumber": "01",
      "title": "Maks 40 karakter fiil odaklı başlık",
      "detail": "Maks 125 karakter net açıklama",
      "promptPreview": "Maks 130 karakter kopyalanabilir kısa Türkçe prompt",
      "captionLine": "Maks 58 karakter alt kinetik altyazı"
    },
    { "stepNumber": "02", "title": "...", "detail": "...", "promptPreview": "...", "captionLine": "..." },
    { "stepNumber": "03", "title": "...", "detail": "...", "promptPreview": "...", "captionLine": "..." }
  ],
  "ctaHeadline": "Tam Rehber ve Hazır Promptlar Sitede"
}

KAYNAK ATÖLYE REHBERİ:
${sourceContext}`;

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 1600,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      console.warn(`[Video Studio] Gemini HTTP ${res.status}; deterministik senaryoya düşülüyor.`);
      return fallback;
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
    if (!rawText) return fallback;

    const cleanedJson = rawText
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsed = JSON.parse(cleanedJson) as {
      hookHeadline?: string;
      hookSubline?: string;
      steps?: Array<Partial<AtolyeReelStep>>;
      ctaHeadline?: string;
    };

    if (!Array.isArray(parsed.steps) || parsed.steps.length < 3) {
      return fallback;
    }

    const normalizedSteps: [AtolyeReelStep, AtolyeReelStep, AtolyeReelStep] = [0, 1, 2].map(
      (idx) => {
        const s = parsed.steps![idx] ?? {};
        const fb = fallback.steps[idx];
        const num = (idx === 0 ? "01" : idx === 1 ? "02" : "03") as "01" | "02" | "03";
        return {
          stepNumber: num,
          title: trimClean(asStr(s.title, fb.title), 46),
          detail: trimClean(asStr(s.detail, fb.detail), 140),
          promptPreview: trimClean(asStr(s.promptPreview, fb.promptPreview), 145),
          captionLine: trimClean(asStr(s.captionLine, fb.captionLine ?? fb.title), 64),
        };
      }
    ) as [AtolyeReelStep, AtolyeReelStep, AtolyeReelStep];

    return {
      ...fallback,
      slug,
      hookHeadline: trimClean(asStr(parsed.hookHeadline, fallback.hookHeadline), 78),
      hookSubline: trimClean(asStr(parsed.hookSubline, fallback.hookSubline), 115),
      steps: normalizedSteps,
      ctaHeadline: trimClean(asStr(parsed.ctaHeadline, fallback.ctaHeadline), 60),
    };
  } catch (err) {
    console.warn(
      "[Video Studio] Gemini senaryo üretimi atlandı, deterministik yedek kullanılıyor:",
      err instanceof Error ? err.message : String(err)
    );
    return fallback;
  }
}

/**
 * Opsiyonel Türkçe TTS seslendirme (ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID tanımlıysa).
 * Tanımlı değilse veya hata verirse asla durmaz; sessiz kinetik altyazılı MP4 üretilir.
 */
async function tryGenerateOptionalTurkishVoiceover(
  props: AtolyeReelProps,
  slug: string
): Promise<string | undefined> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim();
  if (!apiKey || !voiceId) return undefined;

  const narrationText = [
    props.hookHeadline,
    `Birinci adım: ${props.steps[0].title}. ${props.steps[0].detail}`,
    `İkinci adım: ${props.steps[1].title}. ${props.steps[1].detail}`,
    `Üçüncü adım: ${props.steps[2].title}. ${props.steps[2].detail}`,
    "Tam rehber ve kopyalanabilir hazır promptlar SüperZeka nokta club atölye sayfasında.",
  ].join(" ");

  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: narrationText,
          model_id: "eleven_multilingual_v2",
          voice_settings: { stability: 0.55, similarity_boost: 0.75 },
        }),
      }
    );

    if (!res.ok) {
      console.warn(`[Video Studio] Opsiyonel TTS HTTP ${res.status}; sessiz kinetik moda geçildi.`);
      return undefined;
    }

    const bytes = new Uint8Array(await res.arrayBuffer());
    const audioDir = path.join(STUDIO_DIR, "public", "audio");
    fs.mkdirSync(audioDir, { recursive: true });
    const audioPath = path.join(audioDir, `${slug}.mp3`);
    fs.writeFileSync(audioPath, bytes);
    console.log(`[Video Studio] ✓ Opsiyonel Türkçe seslendirme oluşturuldu: ${audioPath}`);
    return `audio/${slug}.mp3`;
  } catch (err) {
    console.warn(
      "[Video Studio] Opsiyonel TTS başarısız, sessiz kinetik MP4 ile devam ediliyor:",
      err instanceof Error ? err.message : String(err)
    );
    return undefined;
  }
}

async function main(): Promise<void> {
  loadRootEnvIfPresent();
  const { slug, help } = parseCliArgs(process.argv.slice(2));

  if (help || !slug) {
    printUsage();
    if (!help) {
      console.error("Hata: --slug <ATOLYE_SLUG> parametresi zorunludur.");
      process.exit(1);
    }
    return;
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim() || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!supabaseUrl || !serviceKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortam değişkenleri zorunludur."
    );
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  console.log(`\n[Video Studio] Atölye rehberi çekiliyor: slug="${slug}"`);
  const { data: row, error } = await supabase
    .from("articles")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (error || !row) {
    throw new Error(
      `Atölye rehberi bulunamadı (slug="${slug}"): ${error?.message ?? "Kayıt yok"}`
    );
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const fallbackProps = buildFallbackReelProps(row as DbRow, slug);
  console.log("[Video Studio] gemini-2.5-flash ile 5 sahneli Türkçe video senaryosu hazırlanıyor...");
  const reelProps = await generateScriptWithGemini(row as DbRow, slug, fallbackProps);

  // Opsiyonel Türkçe seslendirme (hata verirse sessiz kinetik devam)
  const audioFile = await tryGenerateOptionalTurkishVoiceover(reelProps, slug);
  if (audioFile) {
    reelProps.audioSrc = audioFile;
  }

  const propsPath = path.join(OUT_DIR, `${slug}.props.json`);
  const outputMp4Path = path.join(OUT_DIR, `${slug}.mp4`);
  fs.writeFileSync(propsPath, JSON.stringify(reelProps, null, 2), "utf8");

  console.log(`[Video Studio] Senaryo kaydedildi: ${propsPath}`);
  console.log(`[Video Studio] Remotion 9:16 MP4 render başlıyor -> ${outputMp4Path}`);

  const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
  const render = spawnSync(
    npxCmd,
    [
      "remotion",
      "render",
      "src/index.ts",
      "AtolyeReel",
      outputMp4Path,
      `--props=${propsPath}`,
      "--codec=h264",
      "--pixel-format=yuv420p",
    ],
    {
      cwd: STUDIO_DIR,
      stdio: "inherit",
      env: process.env,
    }
  );

  if (render.status !== 0) {
    throw new Error(`Remotion render çıkış kodu ${render.status ?? "unknown"} ile başarısız oldu.`);
  }

  if (!fs.existsSync(outputMp4Path)) {
    throw new Error(`Beklenen MP4 dosyası üretilemedi: ${outputMp4Path}`);
  }

  const sizeMb = (fs.statSync(outputMp4Path).size / (1024 * 1024)).toFixed(2);
  console.log(`\n=============================================================`);
  console.log(`✓ 9:16 ATÖLYE REEL HAZIR`);
  console.log(`  Slug  : ${slug}`);
  console.log(`  Çıktı : ${outputMp4Path} (${sizeMb} MB)`);
  console.log(`  Boyut : 1080x1920 @ 30fps (50 sn, H.264 / yuv420p)`);
  console.log(`  Ses   : ${audioFile ? "Türkçe seslendirme + kinetik altyazı" : "Sessiz kinetik altyazılı"}`);
  console.log(`=============================================================\n`);
}

main().catch((err) => {
  console.error(
    "[Video Studio] KRİTİK HATA:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
