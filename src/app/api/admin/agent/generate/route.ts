import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { slugifyTr } from "@/lib/slugify";

const DEFAULT_MODEL = "gemini-3.8-flash";
const FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
  "gemini-2.5-pro",
] as const;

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

function buildModelChain(requested?: string): string[] {
  const cleaned = typeof requested === "string" ? requested.trim() : "";
  const combined = cleaned
    ? [cleaned, ...FALLBACK_MODELS]
    : [DEFAULT_MODEL, ...FALLBACK_MODELS];
  return Array.from(new Set(combined));
}

function shouldFallback(httpStatus: number, errorMessage: string): boolean {
  if (httpStatus === 429 || httpStatus === 503 || httpStatus === 404) {
    return true;
  }
  const lower = errorMessage.toLowerCase();
  return (
    lower.includes("high demand") ||
    lower.includes("no longer available") ||
    lower.includes("not found") ||
    lower.includes("overloaded") ||
    lower.includes("unavailable") ||
    lower.includes("resource exhausted")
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
  requestedModel?: string;
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  temperature: number;
}): Promise<
  | { ok: true; text: string; usedModel: string }
  | { ok: false; status: number; error: string }
> {
  const chain = buildModelChain(params.requestedModel);
  let lastError = "Gemini API yanıt vermedi.";
  let lastStatus = 502;

  for (let i = 0; i < chain.length; i += 1) {
    const model = chain[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    try {
      const res = await fetch(endpoint, {
        method: "POST",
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
        lastError = errMsg;
        lastStatus = res.status >= 400 && res.status < 600 ? res.status : 502;
        console.warn(
          `[/api/admin/agent/generate] Model "${model}" başarısız (HTTP ${res.status}): ${errMsg}`
        );

        const hasNext = i < chain.length - 1;
        if (hasNext && shouldFallback(res.status, errMsg)) {
          continue;
        }

        return {
          ok: false,
          status: lastStatus === 401 || lastStatus === 403 ? lastStatus : 502,
          error: errMsg,
        };
      }

      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        lastError = `Model "${model}" boş yanıt döndürdü.`;
        if (i < chain.length - 1) continue;
        return { ok: false, status: 502, error: lastError };
      }

      return { ok: true, text, usedModel: model };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Ağ bağlantı hatası";
      lastError = msg;
      console.warn(
        `[/api/admin/agent/generate] Model "${model}" ağ hatası: ${msg}`
      );
      if (i < chain.length - 1) continue;
      return { ok: false, status: 502, error: lastError };
    }
  }

  return {
    ok: false,
    status: 502,
    error: `Tüm yedek modeller denendi (${chain.join(" → ")}), son hata: ${lastError}`,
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

  const apiKey = process.env.GEMINI_API_KEY?.trim();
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
      : DEFAULT_MODEL;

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
- "Hızla değişen dünyada", "devrim niteliğinde", "oyun değiştirici", "çığır açan" gibi klişe AI kalıplarını ve gereksiz ünlem/emoji kullanımını KESİNLİKLE YASAKLA.
- ${getSectionDirective(sectionInput)}
- ${getAudienceDirective(audienceInput)}
- "section" alanı yalnızca "nabiz" veya "atolye" olmalı.
- "audience" alanı yalnızca "herkes", "genc" veya "teknik" olmalı.
- "content" alanı temiz Markdown formatında (## alt başlıklar, maddeler, gerekirse kısa kod/prompt bloğu) ve okunaklı olsun.
- "slug" alanı yalnızca küçük İngilizce harfler, rakamlar ve tire (-) içersin (Türkçe karakterleri dönüştür).
- Yalnızca istenen JSON nesnesini döndür.`;

    const userPrompt = `Aşağıdaki konu/kaynak bilgisinden yayına hazır bir SüperZeka.club içeriği üret:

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
        summary: { type: "STRING" },
        content: { type: "STRING" },
        source_name: { type: "STRING" },
        source_url: { type: "STRING" },
      },
      required: [
        "title",
        "slug",
        "section",
        "audience",
        "summary",
        "content",
        "source_name",
        "source_url",
      ],
    };

    const call = await callGeminiWithFallback({
      apiKey,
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

      return NextResponse.json({
        mode: "article",
        usedModel: call.usedModel,
        result: {
          title,
          slug: slug || `yazi-${Date.now()}`,
          section: resolvedSection,
          audience: resolvedAudience,
          summary: typeof parsed.summary === "string" ? parsed.summary.trim() : "",
          content: typeof parsed.content === "string" ? parsed.content.trim() : "",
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
