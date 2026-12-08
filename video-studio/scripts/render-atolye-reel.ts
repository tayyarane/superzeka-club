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
SüperZeka.club — 02 Atölye 35 sn Hikaye Dikey Video Fabrikası v3 (Remotion 9:16 + Gemini TTS / edge-tts)

Kullanım:
  npm run render:atolye -- --slug "<ATOLYE_SLUG>"

Akış:
  1) Supabase \`articles\` tablosundan ilgili Atölye rehberini çeker.
  2) \`gemini-3.8-flash\` (yedek: \`gemini-3.6-flash\`) ile 5 sahneli, 35 saniyelik hikaye ritimli
     Türkçe video senaryosu (sıfır '...' kesintisi, gerçek Aksiyon/İş Akışı kartları) üretir.
  3) \`gemini-3.8-flash-lite-tts\` ile Türkçe seslendirme üretir; hata olursa ücretsiz
     \`edge-tts\` (tr-TR-AhmetNeural) yedeğine, o da olmazsa sessiz kinetik moda güvenli düşer.
  4) \`npx remotion render\` ile \`video-studio/out/<slug>.mp4\` (1080×1920, 30fps, 35.0 sn) üretir.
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
    durationLabel: "35 SANİYE",
    hookBadge: "02 ATÖLYE • 35 SANİYELİK HİKAYE",
    hookHeadline: completeSentenceClamp(title, 66),
    hookSubline: completeSentenceClamp(subtitle, 96),
    steps: [makeStep(0), makeStep(1), makeStep(2)],
    ctaUrl: "SüperZeka.club/atolye",
    ctaHeadline: "Tam Hikaye ve Hazır Promptlar Sitede",
    ctaSubline: "100+ birincil kaynak • 12 uzman ajan • Türkçe AI Atölyesi",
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

  const prompt = `Sen SüperZeka.club 35 saniyelik hikaye ritimli dikey video (Reels / TikTok / Shorts) senaryo editörüsün.
Aşağıdaki Türkçe Atölye rehberini 1080x1920 dikey, 35.0 saniyelik, 5 sahneli akıcı hikaye videosu JSON'una dönüştür.

KESİN KURALLAR:
- Sıfır çeviri kokusu, sıfır klişe ("yeni bir dönem", "çığır açan", "oyun değiştirici", "devrim niteliğinde", "önemli bir adım" YASAK).
- ASLA üç nokta ("..." veya "…") kullanma; her alan kendi içinde tam biten, eksiksiz bir Türkçe cümle olsun.
- İlk 4 saniyelik Hikaye Kancası (\`hookHeadline\` + \`hookSubline\`) okuru somut bir merak ve problemle yakalasın.
- Adımlarda ASLA boş veya birbirini tekrarlayan prompt kutuları üretme:
  * Adım 01: \`cardKind: "workflow"\` (Hangi araçlar nasıl bağlanır — 3 somut etiket + 1 net \`workflowNote\`, \`promptPreview: ""\`)
  * Adım 02: Gerçek, kopyalanabilir bir Türkçe sistem promptu varsa \`cardKind: "prompt"\` ve \`promptPreview\` (\`detail\` ile AYNI metin OLMAYAN gerçek istem); yoksa \`cardKind: "workflow"\`
  * Adım 03: \`cardKind: "workflow"\` (Ortaya çıkan gerçek çıktı — 3 somut etiket + 1 net \`workflowNote\`, \`promptPreview: ""\`)

Yalnızca geçerli JSON döndür:
{
  "hookHeadline": "En fazla 62 karakter, merak uyandıran hikaye kancası başlık",
  "hookSubline": "En fazla 92 karakter, tam biten tek cümlelik hikaye vaadi",
  "steps": [
    {
      "stepNumber": "01",
      "title": "En fazla 34 karakter fiil odaklı başlık",
      "detail": "En fazla 102 karakter tam cümle açıklama",
      "cardKind": "workflow",
      "promptPreview": "",
      "actionTags": ["Araç 1", "Araç 2", "Bağlantı"],
      "workflowNote": "En fazla 90 karakter araç zinciri aksiyonu",
      "captionLine": "En fazla 54 karakter kısa özet cümle"
    },
    {
      "stepNumber": "02",
      "title": "...",
      "detail": "...",
      "cardKind": "prompt",
      "promptPreview": "En fazla 106 karakter, detail'den farklı kopyalanabilir gerçek Türkçe prompt",
      "actionTags": ["Etiket 1", "Etiket 2", "Etiket 3"],
      "workflowNote": "",
      "captionLine": "..."
    },
    {
      "stepNumber": "03",
      "title": "...",
      "detail": "...",
      "cardKind": "workflow",
      "promptPreview": "",
      "actionTags": ["Gerçek Çıktı", "Hızlı Kontrol", "Hemen Kullan"],
      "workflowNote": "En fazla 90 karakter somut çıktı notu",
      "captionLine": "..."
    }
  ],
  "ctaHeadline": "Tam Hikaye ve Hazır Promptlar Sitede"
}

KAYNAK ATÖLYE REHBERİ:
${sourceContext}`;

  const geminiModels = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"];

  for (const modelName of geminiModels) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        modelName
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 1800,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!res.ok) {
        console.warn(`[Video Studio v3] ${modelName} HTTP ${res.status}; sonraki model deneniyor...`);
        continue;
      }

      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
      if (!rawText) continue;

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
        continue;
      }

      const seenPrompts = new Set<string>();
      const normalizedSteps: [AtolyeReelStep, AtolyeReelStep, AtolyeReelStep] = [0, 1, 2].map(
        (idx) => {
          const s = parsed.steps![idx] ?? {};
          const fb = fallback.steps[idx];
          const num = (idx === 0 ? "01" : idx === 1 ? "02" : "03") as "01" | "02" | "03";

          const title = completeSentenceClamp(asStr(s.title, fb.title), 38);
          const detail = completeSentenceClamp(asStr(s.detail, fb.detail), 108);
          const rawPrompt = completeSentenceClamp(asStr(s.promptPreview, ""), 110);
          const normPrompt = normalizeForOverlap(rawPrompt);
          const tags = Array.isArray(s.actionTags)
            ? s.actionTags
                .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
                .map((t) => completeSentenceClamp(t, 22))
                .slice(0, 3)
            : fb.actionTags ?? ["Hızlı Kurulum", "Net Çıktı", "Hemen Uygula"];

          const duplicatePrompt =
            isSameAsDetail(detail, rawPrompt) ||
            rawPrompt.length < 24 ||
            (normPrompt.length > 0 && seenPrompts.has(normPrompt));
          const cardKind: "prompt" | "workflow" =
            s.cardKind === "prompt" && !duplicatePrompt ? "prompt" : "workflow";

          if (cardKind === "prompt" && normPrompt) {
            seenPrompts.add(normPrompt);
          }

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

      console.log(`[Video Studio v3] ✓ Senaryo üretildi (${modelName}).`);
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
        `[Video Studio v3] ${modelName} senaryo hatası:`,
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  console.warn("[Video Studio v3] Tüm Gemini modelleri başarısız; deterministik yedek kullanılıyor.");
  return fallback;
}

function buildCompactNarrationScript(props: AtolyeReelProps): string {
  // ~35 sn hikaye ritmi için akıcı, doğal Türkçe seslendirme metni
  const clean = (s: string) =>
    completeSentenceClamp(s.replace(/\[[^\]]+\]/g, "ilgili alan"), 140);
  return [
    `${clean(props.hookHeadline)}. ${clean(props.hookSubline)}`,
    `Birinci adım: ${clean(props.steps[0].title)}. ${clean(props.steps[0].detail)}`,
    `İkinci adım: ${clean(props.steps[1].title)}. ${clean(props.steps[1].detail)}`,
    `Üçüncü adım: ${clean(props.steps[2].title)}. ${clean(props.steps[2].detail)}`,
    "Tam hikaye ve kopyalanabilir Türkçe promptlar SüperZeka nokta club atölyede.",
  ].join(" ");
}

function wrapPcmAsWav(pcmBytes: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBytes.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBytes.length, 40);
  return Buffer.concat([header, pcmBytes]);
}

/**
 * Türkçe seslendirme motoru v3:
 * 1) `gemini-3.8-flash-lite-tts` (Google Direct TTS — GEMINI_API_KEY ile)
 * 2) Ücretsiz `edge-tts` (`tr-TR-AhmetNeural` / `tr-TR-EmelNeural`)
 * 3) ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID tanımlıysa ElevenLabs
 * 4) Hata veya `EDGE_TTS_VOICE=none` durumunda durmadan sessiz kinetik MP4 ile devam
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

  // 1) Gemini Direct TTS (`gemini-3.8-flash-lite-tts`)
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    const ttsModel = (process.env.GEMINI_TTS_MODEL ?? "gemini-3.8-flash-lite-tts").trim();
    const ttsVoice = (process.env.GEMINI_TTS_VOICE ?? "Charon").trim();
    try {
      console.log(`[Video Studio v3] Gemini TTS deneniyor (${ttsModel}, ses: ${ttsVoice})...`);
      const ttsRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          ttsModel
        )}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `Doğal, net ve yüksek enerjili bir Türkçe anlatıcı sesiyle, duraksamadan oku:\n${narrationText}`,
                  },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: ttsVoice,
                  },
                },
              },
            },
          }),
        }
      );

      if (ttsRes.ok) {
        const ttsJson = (await ttsRes.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                inlineData?: { mimeType?: string; data?: string };
              }>;
            };
          }>;
        };
        const part = ttsJson.candidates?.[0]?.content?.parts?.find(
          (p) => typeof p.inlineData?.data === "string" && p.inlineData.data.length > 500
        );
        if (part?.inlineData?.data) {
          const mime = (part.inlineData.mimeType ?? "").toLowerCase();
          const rawBuf = Buffer.from(part.inlineData.data, "base64");

          if (mime.includes("mpeg") || mime.includes("mp3")) {
            fs.writeFileSync(audioPath, rawBuf);
            console.log(
              `[Video Studio v3] ✓ Gemini TTS MP3 hazır (${(rawBuf.length / 1024).toFixed(1)} KB)`
            );
            return { audioSrc: `audio/${slug}.mp3`, provider: ttsModel };
          }

          // PCM veya WAV çıktısını WAV'a sar, ffmpeg varsa MP3'e çevir
          const wavPath = path.join(audioDir, `${slug}.wav`);
          const wavBuf = mime.includes("wav") ? rawBuf : wrapPcmAsWav(rawBuf, 24000, 1, 16);
          fs.writeFileSync(wavPath, wavBuf);

          const ff = spawnSync(
            "ffmpeg",
            ["-y", "-i", wavPath, "-codec:a", "libmp3lame", "-b:a", "128k", audioPath],
            { cwd: STUDIO_DIR, stdio: "pipe", timeout: 30_000 }
          );
          if (ff.status === 0 && fs.existsSync(audioPath) && fs.statSync(audioPath).size > 1000) {
            try {
              fs.unlinkSync(wavPath);
            } catch {
              // ignore cleanup
            }
            console.log(
              `[Video Studio v3] ✓ Gemini TTS → MP3 hazır (${(
                fs.statSync(audioPath).size / 1024
              ).toFixed(1)} KB)`
            );
            return { audioSrc: `audio/${slug}.mp3`, provider: ttsModel };
          }

          console.log(
            `[Video Studio v3] ✓ Gemini TTS WAV hazır (${(wavBuf.length / 1024).toFixed(1)} KB)`
          );
          return { audioSrc: `audio/${slug}.wav`, provider: ttsModel };
        }
      } else {
        console.warn(
          `[Video Studio v3] Gemini TTS HTTP ${ttsRes.status}; ücretsiz edge-tts deneniyor...`
        );
      }
    } catch (err) {
      console.warn(
        "[Video Studio v3] Gemini TTS hatası; ücretsiz edge-tts deneniyor:",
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
          "--rate=+8%",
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
          "--rate=+8%",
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
          `[Video Studio v3] Ücretsiz edge-tts seslendirme deneniyor (${voice} via ${runner.cmd})...`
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
          console.log(`[Video Studio v3] ✓ Ücretsiz edge-tts seslendirme hazır (${voice}, ${kb} KB)`);
          return { audioSrc: `audio/${slug}.mp3`, provider: `edge-tts (${voice})` };
        }

        const stderr = (edgeRes.stderr || edgeRes.error?.message || "").trim().slice(0, 180);
        console.warn(
          `[Video Studio v3] ${runner.cmd} (${voice}) başarısız: ${stderr || "komut bulunamadı"}`
        );
        if (edgeRes.error && (edgeRes.error as NodeJS.ErrnoException).code === "ENOENT") {
          continue;
        }
        break;
      } catch (err) {
        console.warn(
          `[Video Studio v3] ${runner.cmd} (${voice}) istisnası:`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
  }

  // 3) ElevenLabs (varsa son yedek)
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
          console.log(`[Video Studio v3] ✓ ElevenLabs Türkçe seslendirme üretildi: ${audioPath}`);
          return { audioSrc: `audio/${slug}.mp3`, provider: "elevenlabs" };
        }
      }
    } catch (err) {
      console.warn(
        "[Video Studio v3] ElevenLabs hatası:",
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  console.warn(
    "[Video Studio v3] Seslendirme üretilemedi; sessiz kinetik altyazılı MP4 ile devam ediliyor."
  );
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

  console.log(`\n[Video Studio v3] Atölye rehberi çekiliyor: slug="${slug}"`);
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
  console.log("[Video Studio v3] gemini-3.8-flash ile 35 sn hikaye ritimli Türkçe senaryo hazırlanıyor...");
  const reelProps = await generateScriptWithGemini(row as DbRow, slug, fallbackProps);

  // Türkçe seslendirme (gemini-3.8-flash-lite-tts → ücretsiz edge-tts → sessiz kinetik fallback)
  const voiceResult = await tryGenerateTurkishVoiceover(reelProps, slug);
  if (voiceResult.audioSrc) {
    reelProps.audioSrc = voiceResult.audioSrc;
  }

  const propsPath = path.join(OUT_DIR, `${slug}.props.json`);
  const outputMp4Path = path.join(OUT_DIR, `${slug}.mp4`);
  fs.writeFileSync(propsPath, JSON.stringify(reelProps, null, 2), "utf8");

  console.log(`[Video Studio v3] Senaryo kaydedildi: ${propsPath}`);
  console.log(`[Video Studio v3] Remotion 9:16 MP4 render başlıyor -> ${outputMp4Path}`);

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
  console.log(`✓ 9:16 ATÖLYE REEL v3 HAZIR`);
  console.log(`  Slug  : ${slug}`);
  console.log(`  Çıktı : ${outputMp4Path} (${sizeMb} MB)`);
  console.log(`  Boyut : 1080x1920 @ 30fps (35.0 sn, hikaye ritimli)`);
  console.log(`  Ses   : ${voiceResult.provider}`);
  console.log(`=============================================================\n`);
}

main().catch((err) => {
  console.error(
    "[Video Studio v3] KRİTİK HATA:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
