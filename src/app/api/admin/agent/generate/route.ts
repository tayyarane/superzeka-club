import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { slugifyTr } from "@/lib/slugify";
import {
  DEFAULT_GEMINI_FALLBACK_MODEL,
  DEFAULT_GEMINI_PRIMARY_MODEL,
} from "@/lib/gemini-models";
import {
  DEFAULT_WRITER_FALLBACK_1,
  upgradeDeprecatedGeminiModel,
} from "@/lib/ai-router";
import { getEnv } from "@/lib/env";
import {
  sanitizeCodeSnippet,
  stripSurroundingQuotes,
} from "@/lib/editorial-desks";

const GENERATE_LLM_TIMEOUT_MS = 45_000;
const GENERATE_RETRY_DELAY_MS = 2_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const VALID_TOOL_CATEGORIES = [
  "Sohbet",
  "Kod",
  "Görsel",
  "Ses & Video",
  "Üretkenlik",
] as const;

const VALID_PRICING = ["Ücretsiz", "Freemium", "Ücretli"] as const;

type SectionInput = "auto" | "nabiz" | "atolye";
type AudienceInput = "auto" | "herkes" | "genc" | "teknik";

interface GenerateRequestBody {
  mode?: "article" | "tool";
  model?: string;
  topicOrSource?: string;
  section?: SectionInput;
  audience?: AudienceInput;
  sourceUrl?: string;
  toolNameOrUrl?: string;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function shouldFallback(httpStatus: number, errorMessage: string): boolean {
  if (
    httpStatus === 408 ||
    httpStatus === 429 ||
    httpStatus === 404 ||
    (httpStatus >= 500 && httpStatus < 600)
  ) {
    return true;
  }
  const lower = errorMessage.toLowerCase();
  return (
    lower.includes("high demand") ||
    lower.includes("503") ||
    lower.includes("429") ||
    lower.includes("rate limit") ||
    lower.includes("no longer available") ||
    lower.includes("not found") ||
    lower.includes("overloaded") ||
    lower.includes("unavailable") ||
    lower.includes("resource exhausted") ||
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    lower.includes("fetch failed") ||
    lower.includes("deadline")
  );
}

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

async function callGeminiWithFallback(params: {
  apiKey: string;
  openrouterKey?: string;
  requestedModel?: string;
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  temperature: number;
}): Promise<
  | { ok: true; text: string; usedModel: string }
  | { ok: false; status: number; error: string }
> {
  const rawPrimary = params.requestedModel?.trim() || DEFAULT_GEMINI_PRIMARY_MODEL;
  const primary = upgradeDeprecatedGeminiModel(rawPrimary, "primary");
  const fallback =
    primary === DEFAULT_GEMINI_FALLBACK_MODEL
      ? DEFAULT_GEMINI_PRIMARY_MODEL
      : DEFAULT_GEMINI_FALLBACK_MODEL;
  const chain = Array.from(new Set([primary, fallback]));

  const attemptedErrors: string[] = [];
  let lastStatus = 502;
  let shouldTryOpenRouter = true;

  for (let i = 0; i < chain.length; i += 1) {
    if (i > 0) {
      await sleep(GENERATE_RETRY_DELAY_MS);
    }

    const model = chain[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(GENERATE_LLM_TIMEOUT_MS),
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": params.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: params.systemInstruction }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: params.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: params.temperature,
            responseMimeType: "application/json",
            responseSchema: params.responseSchema,
          },
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as GeminiResponse;
      const errMsg =
        payload.error?.message || `Gemini API hatası (HTTP ${res.status})`;

      if (!res.ok || payload.error) {
        attemptedErrors.push(`${model}: ${errMsg}`);
        lastStatus = res.status >= 400 && res.status < 600 ? res.status : 502;
        console.warn(
          `[/api/admin/agent/generate] Model "${model}" başarısız (HTTP ${res.status}): ${errMsg}`
        );

        const retryable = shouldFallback(res.status, errMsg);
        if (!retryable) {
          shouldTryOpenRouter = false;
          return {
            ok: false,
            status: lastStatus === 401 || lastStatus === 403 ? lastStatus : 502,
            error: errMsg,
          };
        }
        continue;
      }

      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        attemptedErrors.push(`${model}: boş yanıt`);
        continue;
      }

      return { ok: true, text, usedModel: model };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Ağ bağlantı hatası";
      attemptedErrors.push(`${model}: ${msg}`);
      console.warn(
        `[/api/admin/agent/generate] Model "${model}" hata/timeout: ${msg}`
      );
    }
  }

  // Katman 3: OpenRouter güvenlik ağı (`openai/gpt-4o`)
  if (shouldTryOpenRouter && params.openrouterKey) {
    const openrouterFallbackModel = DEFAULT_WRITER_FALLBACK_1;
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(GENERATE_LLM_TIMEOUT_MS),
        headers: {
          Authorization: `Bearer ${params.openrouterKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://superzeka.club",
          "X-Title": "SuperZeka.club Manual Generator",
        },
        body: JSON.stringify({
          model: openrouterFallbackModel,
          temperature: params.temperature,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: params.systemInstruction },
            { role: "user", content: params.userPrompt },
          ],
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
        model?: string;
        error?: { message?: string };
      };

      const text = payload.choices?.[0]?.message?.content?.trim();
      if (res.ok && !payload.error && text) {
        return {
          ok: true,
          text,
          usedModel: payload.model || openrouterFallbackModel,
        };
      }

      attemptedErrors.push(
        `OpenRouter (${openrouterFallbackModel}): ${payload.error?.message || `HTTP ${res.status}`}`
      );
    } catch (err) {
      attemptedErrors.push(
        `OpenRouter (${openrouterFallbackModel}): ${err instanceof Error ? err.message : "Ağ hatası"}`
      );
    }
  }

  return {
    ok: false,
    status: 502,
    error: `Tüm katmanlar başarısız: ${attemptedErrors.join(" | ")}`,
  };
}

function getAudienceDirective(audience: AudienceInput): string {
  switch (audience) {
    case "herkes":
      return 'Hedef kitle sabit: "herkes". Teknik bilgisi olmayan okurlar dahil herkes için jargondan arındırılmış, sıcak, günlük hayatta hemen işe yarayan, somut örnekli anlatım kullan.';
    case "genc":
      return 'Hedef kitle sabit: "genc". Lise/üniversite öğrencileri ve genç üreticiler için somut proje fikirleri, ücretsiz araçlar ve hafta sonunda uygulanabilir adımlar öne çıksın.';
    case "teknik":
      return 'Hedef kitle sabit: "teknik". Yazılım geliştiriciler, mühendisler ve teknik kurucular için mimari detaylar, gecikme/maliyet analizi, API veya iş akışı netliği öne çıksın.';
    default:
      return 'Hedef kitle OTOMATİK: Konu ve ham metne bakarak en uygun hedef kitleyi kendin seç ("herkes" = günlük hayat / genel okur, "genc" = öğrenci / genç üretici, "teknik" = geliştirici / derin mimari) ve hem yazıyı o tonda yaz hem de seçtiğin değeri JSON içinde "audience" alanında döndür.';
  }
}

function getSectionDirective(section: SectionInput): string {
  if (section === "atolye") {
    return 'Bölüm sabit: "atolye" (Pratik Rehber). Yazıyı adım adım uygulanabilir, başlıklar ve numaralı adımlar içeren, okurun hemen kopyalayıp deneyebileceği bir örnek istemle zenginleştirilmiş temiz Markdown rehber olarak yaz.';
  }
  if (section === "nabiz") {
    return 'Bölüm sabit: "nabiz" (Haber & Analiz). Ne olduğunu ilk paragrafta netçe ver, neden önemli olduğunu ve somut etkisini temiz Markdown alt başlıklarıyla aktar.';
  }
  return 'Bölüm OTOMATİK: Konu ve ham metne bakarak bunun bir haber/gelişme ("nabiz") mi yoksa adım adım uygulamalı rehber/taktik ("atolye") mi olduğuna kendin karar ver; seçtiğin değeri JSON içinde "section" alanında döndür ve yazıyı o bölümün formatında kurgula.';
}

export async function POST(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const [apiKey, openrouterKey] = await Promise.all([
    getEnv("GEMINI_API_KEY"),
    getEnv("OPENROUTER_API_KEY"),
  ]);
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Sunucuda GEMINI_API_KEY ortam değişkeni tanımlı değil. Cloudflare Workers veya .env.local ayarlarına Gemini API anahtarınızı ekleyin.",
      },
      { status: 503 }
    );
  }

  let body: GenerateRequestBody;
  try {
    body = (await request.json()) as GenerateRequestBody;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON isteği." }, { status: 400 });
  }

  const mode = body.mode === "tool" ? "tool" : "article";
  const requestedModel =
    typeof body.model === "string" && body.model.trim().length > 0
      ? body.model.trim()
      : undefined;

  if (mode === "article") {
    const topicOrSource =
      typeof body.topicOrSource === "string" ? body.topicOrSource.trim() : "";
    if (!topicOrSource) {
      return NextResponse.json(
        { error: "Lütfen bir konu, not veya ham haber metni girin." },
        { status: 400 }
      );
    }

    const sectionInput: SectionInput =
      body.section === "nabiz" || body.section === "atolye" ? body.section : "auto";
    const audienceInput: AudienceInput =
      body.audience === "herkes" ||
      body.audience === "genc" ||
      body.audience === "teknik"
        ? body.audience
        : "auto";
    const sourceUrl =
      typeof body.sourceUrl === "string" ? body.sourceUrl.trim() : "";

    const systemInstruction = `Sen SüperZeka.club'ın baş editör yapay zeka ajanısın.
YAZIM İLKELERİN:
- Sıfır gürültü, akıcı, somut, abartısız ve çeviri kokmayan modern Türkçe kullan.
- "Hızla değişen dünyada", "devrim niteliğinde", "oyun değiştirici", "çığır açan", "Yeni Bir Dönem", "... Dönemi", "Dönem Başlıyor", "form faktörü", "dağıtım gücü", "paradigma kayması" gibi klişe AI ve başlık kalıplarını ile gereksiz ünlem/emoji kullanımını KESİNLİKLE YASAKLA. Başlık somut gelişmeyi, sayıyı veya tekniği doğrudan söylesin.
- ZORUNLU ÇİFT KATMAN: Her makalede HEM **Sade Anlatım** HEM DE **Derin Analiz** katmanlarını eksiksiz ve birbirinden tamamen farklı derinlikte üret.
- SADE ANLATIM ("content"): Kuru 3 paragraflık özet yerine **450–600 kelime** bandında gerçek bir haber makalesi yaz. Teknik jargonu ("deterministik", "olasılıksal", "stokastik", "kuantizasyon", "tensör", "çıkarım katmanı", "latency", "inference") KESİNLİKLE kullanma; ne olduğunu, nasıl çalıştığını ve sıradan birinin işini/hayatını nasıl etkileyeceğini günlük hayattan somut örneklerle anlat (temiz Markdown, ## alt başlıklar).
- DERİN ANALİZ ("technical_summary", "technical_content", "technical_bullets", "code_snippet", "verdict"): Kategoriye göre dinamik yaklaş:
  * Model / Donanım / Bilim / Yazılım konularında mimari ve teknik detayları (algoritma, bellek/gecikme/maliyet, donanım/API etkileri) yaz.
  * Ekonomi / Girişim / Politika / Ekosistem konularında pazar etkisi, rekabet analizi, iş modeli/fiyatlama ve stratejik arka planı yaz.
- ${getSectionDirective(sectionInput)}
- ${getAudienceDirective(audienceInput)}
- "section" alanı yalnızca "nabiz" veya "atolye" olmalı.
- "audience" alanı yalnızca "herkes", "genc" veya "teknik" olmalı.
- "technical_summary" en az 3-4 cümlelik (≥180 karakter) derin analiz özeti olsun; "summary_simple" metnini tekrarlama.
- "technical_content" Derin Analiz sekmesi için en az 2-3 detaylı paragraf (≥400 karakter, temiz Markdown ## alt başlıklarla) olsun.
- "technical_bullets" habere özel 3-4 somut analiz maddesi olsun.
- "code_snippet" yalnızca gerçekten API/CLI/kod örneği varsa doldurulsun, yoksa null olsun.
- "slug" alanı yalnızca küçük İngilizce harfler, rakamlar ve tire (-) içersin (Türkçe karakterleri dönüştür).
- Yalnızca istenen JSON nesnesini döndür.`;

    const userPrompt = `Aşağıdaki konu/kaynak bilgisinden hem Sade Anlatım hem Derin Teknik katmanları eksiksiz, yayına hazır bir SüperZeka.club içeriği üret:

KONU / HAM METİN:
${topicOrSource}

BÖLÜM TERCİHİ: ${sectionInput === "auto" ? "Otomatik (sen seç: nabiz veya atolye)" : sectionInput}
HEDEF KİTLE TERCİHİ: ${audienceInput === "auto" ? "Otomatik (sen seç: herkes, genc veya teknik)" : audienceInput}
KAYNAK URL: ${sourceUrl || "Belirtilmedi"}`;

    const responseSchema = {
      type: "OBJECT",
      properties: {
        title: { type: "STRING" },
        slug: { type: "STRING" },
        section: { type: "STRING", enum: ["nabiz", "atolye"] },
        audience: { type: "STRING", enum: ["herkes", "genc", "teknik"] },
        summary_simple: { type: "STRING" },
        one_liner: { type: "STRING" },
        daily_impact: { type: "STRING" },
        content: { type: "STRING" },
        technical_summary: { type: "STRING" },
        technical_content: { type: "STRING" },
        technical_bullets: {
          type: "ARRAY",
          items: { type: "STRING" },
        },
        code_snippet: {
          type: "STRING",
          nullable: true,
        },
        verdict: { type: "STRING" },
        x_summary: { type: "STRING" },
        discussion_prompt: { type: "STRING" },
        tags: {
          type: "ARRAY",
          items: { type: "STRING" },
        },
        source_name: { type: "STRING" },
        source_url: { type: "STRING" },
      },
      required: [
        "title",
        "slug",
        "section",
        "audience",
        "summary_simple",
        "one_liner",
        "daily_impact",
        "content",
        "technical_summary",
        "technical_content",
        "technical_bullets",
        "code_snippet",
        "verdict",
        "x_summary",
        "discussion_prompt",
        "tags",
        "source_name",
        "source_url",
      ],
    };

    const call = await callGeminiWithFallback({
      apiKey,
      openrouterKey,
      requestedModel,
      systemInstruction,
      userPrompt,
      responseSchema,
      temperature: 0.45,
    });

    if (!call.ok) {
      return NextResponse.json({ error: call.error }, { status: call.status });
    }

    try {
      const parsed = JSON.parse(stripJsonFences(call.text)) as Record<string, unknown>;
      const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
      const slug = slugifyTr(
        typeof parsed.slug === "string" && parsed.slug.trim() ? parsed.slug : title
      );

      const resolvedSection: "nabiz" | "atolye" =
        sectionInput !== "auto"
          ? sectionInput
          : parsed.section === "atolye"
            ? "atolye"
            : "nabiz";

      const resolvedAudience: "herkes" | "genc" | "teknik" =
        audienceInput !== "auto"
          ? audienceInput
          : parsed.audience === "genc" || parsed.audience === "teknik"
            ? parsed.audience
            : "herkes";

      const summarySimple =
        typeof parsed.summary_simple === "string" && parsed.summary_simple.trim()
          ? parsed.summary_simple.trim()
          : typeof parsed.summary === "string"
            ? parsed.summary.trim()
            : "";
      const oneLiner =
        typeof parsed.one_liner === "string"
          ? stripSurroundingQuotes(parsed.one_liner)
          : "";
      const dailyImpact =
        typeof parsed.daily_impact === "string" ? parsed.daily_impact.trim() : "";
      const simpleContent =
        typeof parsed.content === "string" ? parsed.content.trim() : "";

      let technicalSummary =
        typeof parsed.technical_summary === "string"
          ? parsed.technical_summary.trim()
          : "";
      let technicalContent =
        typeof parsed.technical_content === "string"
          ? parsed.technical_content.trim()
          : "";
      let technicalBullets = Array.isArray(parsed.technical_bullets)
        ? parsed.technical_bullets
            .filter((b): b is string => typeof b === "string" && b.trim().length >= 20)
            .map((b) => b.trim())
            .slice(0, 5)
        : [];
      let codeSnippet = sanitizeCodeSnippet(parsed.code_snippet);
      let verdict = typeof parsed.verdict === "string" ? parsed.verdict.trim() : "";

      // Derin Teknik eksik veya çok kısa kaldıysa aynı akış içinde otomatik tamamla
      const needsTechCompletion =
        technicalSummary.length < 140 ||
        technicalContent.length < 300 ||
        technicalBullets.length < 3 ||
        verdict.length < 60;

      if (needsTechCompletion) {
        const techCompletionSchema = {
          type: "OBJECT",
          properties: {
            technical_summary: { type: "STRING" },
            technical_content: { type: "STRING" },
            technical_bullets: { type: "ARRAY", items: { type: "STRING" } },
            code_snippet: { type: "STRING", nullable: true },
            verdict: { type: "STRING" },
          },
          required: [
            "technical_summary",
            "technical_content",
            "technical_bullets",
            "code_snippet",
            "verdict",
          ],
        };

        const completionCall = await callGeminiWithFallback({
          apiKey,
          openrouterKey,
          requestedModel: call.usedModel,
          systemInstruction:
            "Sen SüperZeka.club'ın kıdemli teknik editörüsün. Verilen makale için sıfır klişe, mimari ve mühendislik odaklı Derin Teknik katmanını eksiksiz üretirsin.",
          userPrompt: `Aşağıdaki makale için Derin Teknik katmanını eksiksiz tamamla.
- technical_summary: en az 3-4 cümle (≥180 karakter) mimari özet
- technical_content: en az 2-3 detaylı paragraf (≥400 karakter) Markdown analiz (mimari detaylar, model/algoritma analizi, teknik etkiler)
- technical_bullets: 3-4 somut mühendislik maddesi
- code_snippet: yalnızca gerçek kod/API/CLI varsa doldur, yoksa null
- verdict: en az 2 cümlelik net SüperZeka Kararı

BAŞLIK: ${title}
SADE ÖZET: ${summarySimple}
SADE İÇERİK: ${simpleContent.slice(0, 2200)}`,
          responseSchema: techCompletionSchema,
          temperature: 0.35,
        });

        if (completionCall.ok) {
          const completed = JSON.parse(
            stripJsonFences(completionCall.text)
          ) as Record<string, unknown>;
          if (
            typeof completed.technical_summary === "string" &&
            completed.technical_summary.trim().length > technicalSummary.length
          ) {
            technicalSummary = completed.technical_summary.trim();
          }
          if (
            typeof completed.technical_content === "string" &&
            completed.technical_content.trim().length > technicalContent.length
          ) {
            technicalContent = completed.technical_content.trim();
          }
          if (Array.isArray(completed.technical_bullets)) {
            const nextBullets = completed.technical_bullets
              .filter((b): b is string => typeof b === "string" && b.trim().length >= 20)
              .map((b) => b.trim())
              .slice(0, 5);
            if (nextBullets.length > technicalBullets.length) {
              technicalBullets = nextBullets;
            }
          }
          if (!codeSnippet) {
            codeSnippet = sanitizeCodeSnippet(completed.code_snippet);
          }
          if (
            typeof completed.verdict === "string" &&
            completed.verdict.trim().length > verdict.length
          ) {
            verdict = completed.verdict.trim();
          }
        }
      }

      const tags = Array.isArray(parsed.tags)
        ? parsed.tags
            .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
            .map((t) => t.trim().replace(/^#+/, ""))
            .slice(0, 5)
        : [];

      return NextResponse.json({
        mode: "article",
        usedModel: call.usedModel,
        result: {
          title,
          slug: slug || `yazi-${Date.now()}`,
          section: resolvedSection,
          audience: resolvedAudience,
          summary: summarySimple,
          summary_simple: summarySimple,
          one_liner: oneLiner,
          daily_impact: dailyImpact,
          content: simpleContent,
          technical_summary: technicalSummary,
          technical_content: technicalContent,
          technical_bullets: technicalBullets,
          code_snippet: codeSnippet,
          verdict,
          x_summary:
            typeof parsed.x_summary === "string"
              ? stripSurroundingQuotes(parsed.x_summary)
              : "",
          discussion_prompt:
            typeof parsed.discussion_prompt === "string"
              ? stripSurroundingQuotes(parsed.discussion_prompt)
              : "",
          tags,
          source_name:
            typeof parsed.source_name === "string" && parsed.source_name.trim()
              ? parsed.source_name.trim()
              : "SüperZeka Ajanı",
          source_url:
            typeof parsed.source_url === "string" && parsed.source_url.trim()
              ? parsed.source_url.trim()
              : sourceUrl,
        },
      });
    } catch (err) {
      console.error("[/api/admin/agent/generate article] JSON parse hatası:", err);
      return NextResponse.json(
        { error: "Model geçerli JSON üretemedi. Lütfen tekrar deneyin." },
        { status: 502 }
      );
    }
  }

  // mode === "tool"
  const toolNameOrUrl =
    typeof body.toolNameOrUrl === "string" ? body.toolNameOrUrl.trim() : "";
  if (!toolNameOrUrl) {
    return NextResponse.json(
      { error: "Lütfen bir araç adı veya URL girin." },
      { status: 400 }
    );
  }

  const toolSystemInstruction = `Sen SüperZeka.club AI Dizini editör ajanısın.
Görevin verilen yapay zeka aracı veya modeli için tarafsız, abartısız, somut ve akıcı Türkçe bir dizin kartı JSON'u üretmektir.
KURALLAR:
- "category" mutlaka şu 5 değerden biri olmalı: "Sohbet", "Kod", "Görsel", "Ses & Video", "Üretkenlik".
- "pricing" mutlaka şu 3 değerden biri olmalı: "Ücretsiz", "Freemium", "Ücretli".
- "turkish_score" 1.0 ile 10.0 arasında gerçekçi bir sayı (ör. 8.8 veya 9.4) olmalı.
- "description" 1-2 cümlelik net, reklamsız Türkçe özet olsun.
- "url" geçerli bir https:// adresi olsun.
- "slug" yalnızca küçük İngilizce harfler, rakamlar ve tire (-) içersin.
- Yalnızca istenen JSON nesnesini döndür.`;

  const toolSchema = {
    type: "OBJECT",
    properties: {
      name: { type: "STRING" },
      slug: { type: "STRING" },
      description: { type: "STRING" },
      category: { type: "STRING" },
      pricing: { type: "STRING" },
      turkish_score: { type: "NUMBER" },
      url: { type: "STRING" },
    },
    required: [
      "name",
      "slug",
      "description",
      "category",
      "pricing",
      "turkish_score",
      "url",
    ],
  };

  const call = await callGeminiWithFallback({
    apiKey,
    openrouterKey,
    requestedModel,
    systemInstruction: toolSystemInstruction,
    userPrompt: `Şu yapay zeka aracı için SüperZeka.club Dizin kartı üret: ${toolNameOrUrl}`,
    responseSchema: toolSchema,
    temperature: 0.3,
  });

  if (!call.ok) {
    return NextResponse.json({ error: call.error }, { status: call.status });
  }

  try {
    const parsed = JSON.parse(stripJsonFences(call.text)) as Record<string, unknown>;
    const name = typeof parsed.name === "string" ? parsed.name.trim() : toolNameOrUrl;
    const slug = slugifyTr(
      typeof parsed.slug === "string" && parsed.slug.trim() ? parsed.slug : name
    );
    const rawCat = typeof parsed.category === "string" ? parsed.category.trim() : "Sohbet";
    const category = (VALID_TOOL_CATEGORIES as readonly string[]).includes(rawCat)
      ? rawCat
      : "Sohbet";
    const rawPricing = typeof parsed.pricing === "string" ? parsed.pricing.trim() : "Freemium";
    const pricing = (VALID_PRICING as readonly string[]).includes(rawPricing)
      ? rawPricing
      : "Freemium";
    const rawScore = Number(parsed.turkish_score);
    const turkish_score = Number.isFinite(rawScore)
      ? Math.min(10, Math.max(1, Math.round(rawScore * 10) / 10))
      : 8.5;

    let url = typeof parsed.url === "string" ? parsed.url.trim() : "";
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      url = toolNameOrUrl.startsWith("http") ? toolNameOrUrl : `https://${slug}.com`;
    }

    return NextResponse.json({
      mode: "tool",
      usedModel: call.usedModel,
      result: {
        name,
        slug: slug || `arac-${Date.now()}`,
        description: typeof parsed.description === "string" ? parsed.description.trim() : "",
        category,
        pricing,
        turkish_score,
        url,
      },
    });
  } catch (err) {
    console.error("[/api/admin/agent/generate tool] JSON parse hatası:", err);
    return NextResponse.json(
      { error: "Model geçerli JSON üretemedi. Lütfen tekrar deneyin." },
      { status: 502 }
    );
  }
}
