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
SüperZeka.club — 02 Atölye 30 sn Dikey Video Fabrikası v2 (Remotion 9:16 + edge-tts)

Kullanım:
  npm run render:atolye -- --slug "<ATOLYE_SLUG>"

Akış:
  1) Supabase \`articles\` tablosundan ilgili Atölye rehberini çeker.
  2) \`gemini-2.5-flash\` ile 5 sahneli sıkı Türkçe video senaryosu (sıfır '...' kesintisi) üretir.
  3) ELEVENLABS_API_KEY varsa ElevenLabs ile, yoksa ücretsiz \`edge-tts\` (tr-TR-AhmetNeural)
     ile Türkçe seslendirme MP3'ü oluşturur (hata olursa sessiz kinetik moda düşer).
  4) \`npx remotion render\` ile \`video-studio/out/<slug>.mp4\` (1080×1920, 30fps, 30.5 sn) üretir.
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

/**
 * Metni ASLA `…` veya `...` ile kelime ortasından kesmeden temiz tam cümle/ifade sınırında kırpar.
 */
function completeSentenceClamp(raw: string, maxLen: number): string {
  const clean = raw
    .replace(/\u2026/g, "")
    .replace(/\.{2,}/g, ".")
    .replace(/\s+/g, " ")
    .trim();

  if (clean.length <= maxLen) return clean;

  const window = clean.slice(0, maxLen);

  // Önce tam cümle bitişi (. ! ?) ara
  const sentenceEnd = Math.max(
    window.lastIndexOf(". "),
    window.lastIndexOf("! "),
    window.lastIndexOf("? "),
    window.endsWith(".") || window.endsWith("!") || window.endsWith("?")
      ? window.length - 1
      : -1
  );
  if (sentenceEnd >= Math.floor(maxLen * 0.45)) {
    return window.slice(0, sentenceEnd + 1).trim();
  }

  // Sonra temiz yan cümle sınırı (; , — :) ara
  const clauseEnd = Math.max(
    window.lastIndexOf("; "),
    window.lastIndexOf(", "),
    window.lastIndexOf(" — ")
  );
  if (clauseEnd >= Math.floor(maxLen * 0.55)) {
    return window.slice(0, clauseEnd).replace(/[,;—:\-\s]+$/, "").trim();
  }

  // Son çare: tam kelime sınırı (kesinlikle `…` eklemeden)
  const lastSpace = window.lastIndexOf(" ");
  const cut = lastSpace > Math.floor(maxLen * 0.5) ? window.slice(0, lastSpace) : window;
  return cut.replace(/[,;—:\-\s]+$/, "").trim();
}

function normalizeForOverlap(text: string): string {
  return text
    .toLocaleLowerCase("tr-TR")
    .replace(/[^a-zçğıöşü0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isSameAsDetail(detail: string, candidate?: string): boolean {
  if (!candidate || candidate.trim().length < 14) return true;
  const a = normalizeForOverlap(detail);
  const b = normalizeForOverlap(candidate);
  if (!a || !b) return true;
  if (a === b || a.includes(b) || b.includes(a)) return true;

  const setA = new Set(a.split(" ").filter((w) => w.length >= 3));
  const wordsB = b.split(" ").filter((w) => w.length >= 3);
  if (setA.size === 0 || wordsB.length === 0) return false;
  let hits = 0;
  for (const w of wordsB) {
    if (setA.has(w)) hits += 1;
  }
  return hits / wordsB.length >= 0.65;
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

  const tools = asStringList(row.tools_needed ?? meta?.toolsNeeded).slice(0, 3);
  const starterPrompt = asStr(
    try30?.starterPrompt ?? codeEx?.snippet ?? row.code_snippet,
    ""
  );

  const defaultTitles = [
    "Hedefi ve Çıktıyı Netleştir",
    "Hazır Promptu Uygula",
    "Sonucu Kontrol Et ve Kaydet",
  ];
  const defaultTags: [string[], string[], string[]] = [
    tools.length >= 2 ? tools : ["Net Hedef", "Kısa Girdi", "Hızlı Kurulum"],
    ["Türkçe İstem", "Sıfır Jargon", "Doğrudan Çıktı"],
    ["Hızlı Teyit", "Tekrar Kullan", "Zaman Kazan"],
  ];

  const makeStep = (idx: 0 | 1 | 2): AtolyeReelStep => {
    const num = (idx === 0 ? "01" : idx === 1 ? "02" : "03") as "01" | "02" | "03";
    const detail = completeSentenceClamp(rawSteps[idx] ?? subtitle, 105);
    const cleanedPrompt =
      idx === 1 && starterPrompt
        ? completeSentenceClamp(starterPrompt, 108)
        : "";
    const hasDistinctPrompt = Boolean(cleanedPrompt) && !isSameAsDetail(detail, cleanedPrompt);

    return {
      stepNumber: num,
      title: completeSentenceClamp(defaultTitles[idx], 36),
      detail,
      cardKind: hasDistinctPrompt ? "prompt" : "workflow",
      promptPreview: hasDistinctPrompt ? cleanedPrompt : undefined,
      actionTags: defaultTags[idx],
      workflowNote: hasDistinctPrompt
        ? undefined
        : completeSentenceClamp(
            rawSteps[idx + 3] ?? "Bu adımı 2 dakikada kendi iş akışına uyarla.",
            92
          ),
      captionLine: completeSentenceClamp(`Adım ${num}: ${defaultTitles[idx]}`, 56),
    };
  };

  return {
    slug,
    track,
    durationLabel: "30 SANİYE",
    hookBadge: "02 ATÖLYE • 30 SANİYEDE ÖĞREN",
    hookHeadline: completeSentenceClamp(title, 66),
    hookSubline: completeSentenceClamp(subtitle, 96),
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

  const prompt = `Sen SüperZeka.club 30 saniyelik yüksek ritimli dikey video (Reels / TikTok / Shorts) senaryo editörüsün.
Aşağıdaki Türkçe Atölye rehberini 1080x1920 dikey, 30.5 saniyelik, 5 sahneli sıkı kinetik video JSON'una dönüştür.

KESİN KURALLAR:
- Sıfır çeviri kokusu, sıfır klişe ("yeni bir dönem", "çığır açan", "oyun değiştirici", "devrim niteliğinde" YASAK).
- ASLA üç nokta ("..." veya "…") kullanma; her alan kendi içinde biten tam ve kısa bir Türkçe cümle olsun.
- \`hookSubline\` en fazla 92 karakterlik tam cümle olsun.
- Her adım için \`detail\` en fazla 102 karakterlik tam cümle olsun.
- Eğer o adımda gerçekten kopyalanabilir bir Türkçe AI istemi varsa \`cardKind: "prompt"\` ve \`promptPreview\` (en fazla 106 karakter, \`detail\` ile AYNI metin OLMAYAN gerçek istem) ver.
- Eğer o adım bir kurulum/kontrol/iş akışı adımıysa \`cardKind: "workflow"\`, 3 kısa etiket (\`actionTags\`, her biri 2-3 kelime) ve 1 kısa \`workflowNote\` (en fazla 90 karakter) ver; \`promptPreview\` alanını boş bırak.
- En az 1 adımda \`cardKind: "prompt"\`, en az 1 adımda \`cardKind: "workflow"\` kullan ki video akışı zengin dursun.

Yalnızca geçerli JSON döndür:
{
  "hookHeadline": "En fazla 62 karakter, somut fayda veren vurucu Türkçe başlık",
  "hookSubline": "En fazla 92 karakter, tam biten tek cümlelik vaat",
  "steps": [
    {
      "stepNumber": "01",
      "title": "En fazla 34 karakter fiil odaklı başlık",
      "detail": "En fazla 102 karakter tam cümle açıklama",
      "cardKind": "prompt",
      "promptPreview": "En fazla 106 karakter, detail'den farklı kopyalanabilir gerçek Türkçe prompt",
      "actionTags": ["Etiket 1", "Etiket 2", "Etiket 3"],
      "workflowNote": "",
      "captionLine": "En fazla 54 karakter kısa özet cümle"
    },
    {
      "stepNumber": "02",
      "title": "...",
      "detail": "...",
      "cardKind": "workflow",
      "promptPreview": "",
      "actionTags": ["Etiket 1", "Etiket 2", "Etiket 3"],
      "workflowNote": "En fazla 90 karakter net aksiyon çıktısı",
      "captionLine": "..."
    },
    {
      "stepNumber": "03",
      "title": "...",
      "detail": "...",
      "cardKind": "prompt",
      "promptPreview": "...",
      "actionTags": ["Etiket 1", "Etiket 2", "Etiket 3"],
      "workflowNote": "",
      "captionLine": "..."
    }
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

        const title = completeSentenceClamp(asStr(s.title, fb.title), 38);
        const detail = completeSentenceClamp(asStr(s.detail, fb.detail), 108);
        const rawPrompt = completeSentenceClamp(asStr(s.promptPreview, ""), 110);
        const tags = Array.isArray(s.actionTags)
          ? s.actionTags
              .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
              .map((t) => completeSentenceClamp(t, 22))
              .slice(0, 3)
          : fb.actionTags ?? ["Hızlı Kurulum", "Net Çıktı", "Hemen Uygula"];

        const duplicatePrompt = isSameAsDetail(detail, rawPrompt);
        const cardKind: "prompt" | "workflow" =
          s.cardKind === "workflow" || duplicatePrompt ? "workflow" : "prompt";

        const workflowNote =
          cardKind === "workflow"
            ? completeSentenceClamp(
                asStr(s.workflowNote, fb.workflowNote ?? "Bu adımı doğrudan iş akışına ekle."),
                94
              )
            : undefined;

        return {
          stepNumber: num,
          title,
          detail,
          cardKind,
          promptPreview: cardKind === "prompt" ? rawPrompt : undefined,
          actionTags: tags.length >= 2 ? tags : ["Net Hedef", "Hızlı Uygula", "Temiz Çıktı"],
          workflowNote,
          captionLine: completeSentenceClamp(
            asStr(s.captionLine, fb.captionLine ?? `Adım ${num}: ${title}`),
            58
          ),
        };
      }
    ) as [AtolyeReelStep, AtolyeReelStep, AtolyeReelStep];

    return {
      ...fallback,
      slug,
      hookHeadline: completeSentenceClamp(asStr(parsed.hookHeadline, fallback.hookHeadline), 66),
      hookSubline: completeSentenceClamp(asStr(parsed.hookSubline, fallback.hookSubline), 96),
      steps: normalizedSteps,
      ctaHeadline: completeSentenceClamp(asStr(parsed.ctaHeadline, fallback.ctaHeadline), 56),
    };
  } catch (err) {
    console.warn(
      "[Video Studio] Gemini senaryo üretimi atlandı, deterministik yedek kullanılıyor:",
      err instanceof Error ? err.message : String(err)
    );
    return fallback;
  }
}

function buildCompactNarrationScript(props: AtolyeReelProps): string {
  // ~30 sn hedefi için sıkı, doğal, hızlı akışlı Türkçe seslendirme metni
  const clean = (s: string) => s.replace(/\[[^\]]+\]/g, "ilgili alan").replace(/\s+/g, " ").trim();
  return [
    `${clean(props.hookHeadline)}.`,
    `Birinci adım: ${clean(props.steps[0].title)}. ${clean(props.steps[0].detail)}`,
    `İkinci adım: ${clean(props.steps[1].title)}. ${clean(props.steps[1].detail)}`,
    `Üçüncü adım: ${clean(props.steps[2].title)}. ${clean(props.steps[2].detail)}`,
    "Tam rehber ve hazır Türkçe promptlar SüperZeka nokta club atölyede.",
  ].join(" ");
}

/**
 * Türkçe seslendirme motoru:
 * 1) ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID tanımlıysa ElevenLabs
 * 2) Değilse ücretsiz `edge-tts` (`tr-TR-AhmetNeural` / `tr-TR-EmelNeural`)
 * 3) Hata veya `EDGE_TTS_VOICE=none` durumunda durmadan sessiz kinetik MP4 ile devam
 */
async function tryGenerateTurkishVoiceover(
  props: AtolyeReelProps,
  slug: string
): Promise<{ audioSrc?: string; provider: string }> {
  const voicePreference = (process.env.EDGE_TTS_VOICE ?? "tr-TR-AhmetNeural").trim();
  if (voicePreference.toLowerCase() === "none") {
    return { provider: "disabled" };
  }

  const audioDir = path.join(STUDIO_DIR, "public", "audio");
  fs.mkdirSync(audioDir, { recursive: true });
  const audioPath = path.join(audioDir, `${slug}.mp3`);
  const narrationText = buildCompactNarrationScript(props);

  // 1) ElevenLabs (varsa)
  const elevenKey = process.env.ELEVENLABS_API_KEY?.trim();
  const elevenVoice = process.env.ELEVENLABS_VOICE_ID?.trim();
  if (elevenKey && elevenVoice) {
    try {
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(elevenVoice)}`,
        {
          method: "POST",
          headers: {
            "xi-api-key": elevenKey,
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

      if (res.ok) {
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.length > 1000) {
          fs.writeFileSync(audioPath, bytes);
          console.log(`[Video Studio] ✓ ElevenLabs Türkçe seslendirme üretildi: ${audioPath}`);
          return { audioSrc: `audio/${slug}.mp3`, provider: "elevenlabs" };
        }
      } else {
        console.warn(`[Video Studio] ElevenLabs HTTP ${res.status}; ücretsiz edge-tts deneniyor...`);
      }
    } catch (err) {
      console.warn(
        "[Video Studio] ElevenLabs hatası; ücretsiz edge-tts deneniyor:",
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  // 2) Ücretsiz edge-tts fallback (tr-TR-AhmetNeural → tr-TR-EmelNeural)
  const voicesToTry = Array.from(
    new Set([
      voicePreference || "tr-TR-AhmetNeural",
      "tr-TR-AhmetNeural",
      "tr-TR-EmelNeural",
    ])
  );

  for (const voice of voicesToTry) {
    const runners: Array<{ cmd: string; args: string[] }> = [
      {
        cmd: "edge-tts",
        args: [
          "--voice",
          voice,
          "--rate=+12%",
          "--text",
          narrationText,
          "--write-media",
          audioPath,
        ],
      },
      {
        cmd: "python3",
        args: [
          "-m",
          "edge_tts",
          "--voice",
          voice,
          "--rate=+12%",
          "--text",
          narrationText,
          "--write-media",
          audioPath,
        ],
      },
    ];

    for (const runner of runners) {
      try {
        console.log(
          `[Video Studio] Ücretsiz edge-tts seslendirme deneniyor (${voice} via ${runner.cmd})...`
        );
        const edgeRes = spawnSync(runner.cmd, runner.args, {
          cwd: STUDIO_DIR,
          stdio: "pipe",
          encoding: "utf8",
          timeout: 60_000,
        });

        if (
          edgeRes.status === 0 &&
          fs.existsSync(audioPath) &&
          fs.statSync(audioPath).size > 1000
        ) {
          const kb = (fs.statSync(audioPath).size / 1024).toFixed(1);
          console.log(`[Video Studio] ✓ Ücretsiz edge-tts seslendirme hazır (${voice}, ${kb} KB)`);
          return { audioSrc: `audio/${slug}.mp3`, provider: `edge-tts (${voice})` };
        }

        const stderr = (edgeRes.stderr || edgeRes.error?.message || "").trim().slice(0, 180);
        console.warn(
          `[Video Studio] ${runner.cmd} (${voice}) başarısız: ${stderr || "komut bulunamadı"}`
        );
        if (edgeRes.error && (edgeRes.error as NodeJS.ErrnoException).code === "ENOENT") {
          continue; // sonraki runner'ı (python3 -m edge_tts) dene
        }
        break; // runtime hatasında bir sonraki sese geç
      } catch (err) {
        console.warn(
          `[Video Studio] ${runner.cmd} (${voice}) istisnası:`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
  }

  console.warn("[Video Studio] Seslendirme üretilemedi; sessiz kinetik altyazılı MP4 ile devam ediliyor.");
  return { provider: "silent" };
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

  console.log(`\n[Video Studio v2] Atölye rehberi çekiliyor: slug="${slug}"`);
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
  console.log("[Video Studio v2] gemini-2.5-flash ile 30 sn sıkı Türkçe senaryo hazırlanıyor...");
  const reelProps = await generateScriptWithGemini(row as DbRow, slug, fallbackProps);

  // Türkçe seslendirme (ElevenLabs → ücretsiz edge-tts → sessiz kinetik fallback)
  const voiceResult = await tryGenerateTurkishVoiceover(reelProps, slug);
  if (voiceResult.audioSrc) {
    reelProps.audioSrc = voiceResult.audioSrc;
  }

  const propsPath = path.join(OUT_DIR, `${slug}.props.json`);
  const outputMp4Path = path.join(OUT_DIR, `${slug}.mp4`);
  fs.writeFileSync(propsPath, JSON.stringify(reelProps, null, 2), "utf8");

  console.log(`[Video Studio v2] Senaryo kaydedildi: ${propsPath}`);
  console.log(`[Video Studio v2] Remotion 9:16 MP4 render başlıyor -> ${outputMp4Path}`);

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
  console.log(`✓ 9:16 ATÖLYE REEL v2 HAZIR`);
  console.log(`  Slug  : ${slug}`);
  console.log(`  Çıktı : ${outputMp4Path} (${sizeMb} MB)`);
  console.log(`  Boyut : 1080x1920 @ 30fps (30.5 sn, Reels güvenli alanlı)`);
  console.log(`  Ses   : ${voiceResult.provider}`);
  console.log(`=============================================================\n`);
}

main().catch((err) => {
  console.error(
    "[Video Studio v2] KRİTİK HATA:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
