import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { safeAdminUpdate } from "@/lib/admin-db";
import { runTaskLLM } from "@/lib/ai-router";
import { BEAT_DESCRIPTORS, parseBeatKey, type BeatKey } from "@/lib/editorial-desks";
import {
  DESK_VOICE_PROFILES,
  NATURAL_TURKISH_QUALITY_SHIELD,
} from "@/lib/pipeline-engine";
import { researchTopic, type ResearchDossier } from "@/lib/researcher";

export const dynamic = "force-dynamic";

const RevisedArticleSchema = z.object({
  title: z.string().min(8),
  summary_simple: z.string().min(20),
  one_liner: z.string().min(15),
  daily_impact: z.string().min(20),
  content: z.string().min(120),
  technical_summary: z.string().min(25),
  technical_content: z.string().min(200),
  technical_bullets: z.array(z.string().min(4)).min(2).max(8),
  verdict: z.string().min(15),
  x_summary: z.string().min(20).max(280),
});

type RevisedArticleOutput = z.infer<typeof RevisedArticleSchema>;
type DbRow = Record<string, unknown>;

function asStr(val: unknown, fallback = ""): string {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : fallback;
}

function asRecord(val: unknown): DbRow | null {
  return val && typeof val === "object" && !Array.isArray(val) ? (val as DbRow) : null;
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim());
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

interface ReviseRequestBody {
  articleId?: unknown;
  directive?: unknown;
  saveAsRule?: unknown;
}

export async function POST(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  let body: ReviseRequestBody;
  try {
    body = (await request.json()) as ReviseRequestBody;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  const articleId = asStr(body.articleId);
  const directive = asStr(body.directive).slice(0, 2000);
  const saveAsRule = body.saveAsRule === true;

  if (!articleId) {
    return NextResponse.json({ error: "`articleId` zorunludur." }, { status: 400 });
  }
  if (directive.length < 6) {
    return NextResponse.json(
      { error: "Lütfen en az 6 karakterlik net bir yayın masası direktifi yazın." },
      { status: 400 }
    );
  }

  // 1) Mevcut makaleyi yükle
  const { data: articleData, error: fetchErr } = await supabase
    .from("articles")
    .select("*")
    .eq("id", articleId)
    .maybeSingle();

  if (fetchErr || !articleData) {
    return NextResponse.json(
      { error: fetchErr?.message || "Makale bulunamadı." },
      { status: 404 }
    );
  }

  const row = articleData as DbRow;
  const agentMeta = asRecord(row.agent_meta) ?? {};
  const simpleObj = asRecord(row.simple) ?? {};
  const techObj = asRecord(row.technical) ?? {};
  const metaAuthor = asRecord(agentMeta.author) ?? {};

  const beat: BeatKey =
    parseBeatKey(row.beat ?? agentMeta.beat ?? row.category) ?? "models_code";
  const beatInfo = BEAT_DESCRIPTORS[beat];
  const voiceProfile = DESK_VOICE_PROFILES[beat];
  const reporterSlug = asStr(metaAuthor.slug, beatInfo.reporterSlug).toLowerCase();

  // 2) Araştırma dosyasını al; eski haberde yoksa birincil URL'yi Kerem ile yeniden tara
  let dossier: ResearchDossier | null =
    asRecord(agentMeta.research_dossier) as ResearchDossier | null;
  let reResearched = false;
  const sourceUrl = asStr(row.source_url);

  if (!dossier && sourceUrl && /^https?:\/\//i.test(sourceUrl)) {
    try {
      const fresh = await researchTopic({
        title: asStr(row.title, "Haber"),
        url: sourceUrl,
        source_name: asStr(row.source_name, "Birincil Kaynak"),
        beat,
        summary: asStr(row.summary_simple ?? row.summary ?? row.subtitle),
      });
      if (!fresh.killedByInsufficientSources) {
        dossier = fresh;
        reResearched = true;
      }
    } catch (err) {
      console.warn(
        "[/api/admin/articles/revise] Kerem yeniden tarama uyarısı:",
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  // Mevcut makale alanlarını derle
  const currentTitle = asStr(row.title);
  const currentSummary = asStr(row.summary_simple ?? row.subtitle ?? row.summary);
  const currentOneLiner = asStr(row.one_liner ?? simpleObj.tldr);
  const currentDailyImpact = asStr(row.daily_impact ?? simpleObj.dailyImpact);
  const currentSimpleContent = asStr(
    row.content ?? row.simple_content,
    asStringArray(simpleObj.paragraphs).join("\n\n")
  );
  const currentTechSummary = asStr(
    row.technical_summary ?? techObj.executiveSummary
  );
  const currentTechContent = asStr(
    row.technical_content ?? techObj.deepAnalysis
  );
  const currentTechBullets = asStringArray(
    row.technical_bullets ?? techObj.architectureNotes
  );
  const currentVerdict = asStr(row.verdict ?? techObj.builderVerdict);
  const currentXSummary = asStr(row.x_summary ?? agentMeta.xSummary);

  // Dossier bloğu (sayılar + birincil linkler + arXiv/resmi figür URL'leri)
  const dossierParts: string[] = [];
  if (dossier) {
    const dRec = dossier as unknown as Record<string, unknown>;
    const box2 = asStringArray(dRec.box2_verified_numbers);
    const box3 = asStringArray(dRec.box3_methodology_and_limits);
    const mediaList = Array.isArray(dRec.box5_official_media)
      ? dRec.box5_official_media
      : Array.isArray(dRec.officialMedia)
        ? dRec.officialMedia
        : [];
    const excerpt = asStr(dRec.primarySourceExcerpt).slice(0, 9000);

    if (box2.length > 0) {
      dossierParts.push(`DOĞRULANMIŞ SAYILAR (KUTU 2):\n- ${box2.join("\n- ")}`);
    }
    if (box3.length > 0) {
      dossierParts.push(`METODOLOJİ & KISITLAR (KUTU 3):\n- ${box3.join("\n- ")}`);
    }
    if (mediaList.length > 0) {
      const mediaLines = mediaList
        .slice(0, 5)
        .map((m, idx) => {
          const rec = asRecord(m);
          const url = asStr(rec?.imageUrl);
          const cap = asStr(rec?.caption, "Birincil grafik/şema");
          return url ? `${idx + 1}. ![${cap}](${url})` : "";
        })
        .filter(Boolean);
      if (mediaLines.length > 0) {
        dossierParts.push(
          `BİRİNCİL RESMİ GÖRSEL / ARXIV ŞEMALARI (KUTU 5 — Derin Analiz'e Markdown ile gömülebilir):\n${mediaLines.join("\n")}`
        );
      }
    }
    if (excerpt) {
      dossierParts.push(`BİRİNCİL KAYNAK METNİ:\n${excerpt}`);
    }
  }

  const systemPrompt = [
    `Sen SüperZeka.club ${beatInfo.deskLabel} masasının kıdemli muhabiri (${reporterSlug}) olarak Genel Yayın Yönetmeni'nin (GYY) revize direktifini eksiksiz uyguluyorsun.`,
    `Kimlik: ${voiceProfile.persona}`,
    `Zorunlu Sorgulama Ekseni: ${voiceProfile.checklist}`,
    `İmza Kuralı: ${voiceProfile.signatureRule}`,
    `Böyle yazarım (Örnek): "${voiceProfile.goodExample}"`,
    `Böyle ASLA yazmam: "${voiceProfile.badExample}"`,
    "",
    NATURAL_TURKISH_QUALITY_SHIELD,
  ].join("\n");

  const userPrompt = `Genel Yayın Yönetmeni (GYY) aşağıdaki makaleyi revize etmeni istedi.
GYY direktifini eksiksiz, cerrahi ve yüksek editoryal ustalıkla uygula; yalnızca mevcut makale + araştırma dosyasındaki doğrulanmış verilere dayan, asla yeni rakam uydurma.

[GYY DİREKTİFİ — ZORUNLU UYGULA]
${directive}

[MEVCUT MAKALE]
- title: ${currentTitle}
- summary_simple: ${currentSummary}
- one_liner: ${currentOneLiner}
- daily_impact: ${currentDailyImpact}
- content (Sade Anlatım):
${currentSimpleContent}

- technical_summary: ${currentTechSummary}
- technical_content (Derin Analiz):
${currentTechContent}
- technical_bullets: ${JSON.stringify(currentTechBullets)}
- verdict: ${currentVerdict}
- x_summary: ${currentXSummary}

${dossierParts.length > 0 ? `[KEREM ARAŞTIRMA DOSYASI & GÖRSELLER]\n${dossierParts.join("\n\n")}\n` : ""}

Yalnızca aşağıdaki alanları içeren geçerli JSON nesnesi döndür:
{
  "title": "Klişesiz, somut Türkçe başlık",
  "summary_simple": "130-165 karakter akıcı spot özet",
  "one_liner": "Tek cümlelik vurucu özet",
  "daily_impact": "Somut günlük etki (2-3 cümle)",
  "content": "220-320 kelime Sade Anlatım (sözlük tanımı olmadan doğrudan olaya giren giriş, 1 günlük benzetme, sonunda '## Özetle Ne Değişti?' altında 3 madde)",
  "technical_summary": "Derin Analiz için 2-3 cümle yönetici özeti",
  "technical_content": "550-850 kelime Derin Analiz (Markdown alt başlıklar, gerekirse KUTU 5'teki birincil arXiv/grafik şemalarını '![Açıklama](URL)\\n*Kaynak: ...*' ile gömerek)",
  "technical_bullets": ["3-5 somut teknik/stratejik not"],
  "verdict": "Net editoryal hüküm",
  "x_summary": "En fazla 220 karakter, sıfır link/hashtag/emoji, keskin Türkçe X özeti"
}`;

  try {
    const llmResult = await runTaskLLM<RevisedArticleOutput>({
      tier: "writer",
      agentSlug: reporterSlug,
      userPrompt,
      fallbackSystemPrompt: systemPrompt,
      jsonMode: true,
      temperature: 0.4,
      maxOutputTokens: 8192,
      schema: RevisedArticleSchema,
    });

    if (!llmResult.data) {
      return NextResponse.json(
        { error: "Revize çıktısı geçerli JSON şemasına dönüştürülemedi." },
        { status: 502 }
      );
    }

    const rev = llmResult.data;
    const paragraphs = splitParagraphs(rev.content);
    const updatedAgentMeta: Record<string, unknown> = {
      ...agentMeta,
      xSummary: rev.x_summary,
      lastGyyDirective: directive,
      lastRevisedAt: new Date().toISOString(),
      lastRevisedModel: llmResult.usedModel,
      ...(reResearched && dossier ? { research_dossier: dossier } : {}),
    };

    const { data: updatedRow, error: updateErr } = await safeAdminUpdate(
      supabase,
      "articles",
      articleId,
      {
        title: rev.title,
        subtitle: rev.summary_simple,
        summary: rev.summary_simple,
        summary_simple: rev.summary_simple,
        one_liner: rev.one_liner,
        daily_impact: rev.daily_impact,
        content: rev.content,
        simple_content: rev.content,
        technical_summary: rev.technical_summary,
        technical_content: rev.technical_content,
        technical_bullets: rev.technical_bullets,
        verdict: rev.verdict,
        x_summary: rev.x_summary,
        agent_meta: updatedAgentMeta,
        simple: {
          ...simpleObj,
          tldr: rev.one_liner,
          dailyImpact: rev.daily_impact,
          paragraphs: paragraphs.length > 0 ? paragraphs : [rev.summary_simple],
        },
        technical: {
          ...techObj,
          executiveSummary: rev.technical_summary,
          deepAnalysis: rev.technical_content,
          architectureNotes: rev.technical_bullets,
          builderVerdict: rev.verdict,
        },
      }
    );

    if (updateErr || !updatedRow) {
      return NextResponse.json(
        {
          error: updateErr?.message || "Revize edilen makale kaydedilemedi.",
        },
        { status: 500 }
      );
    }

    // Opsiyonel: Direktifi yazarın kalıcı `agent_rules` kuralı olarak kaydet
    let ruleSaved = false;
    if (saveAsRule) {
      try {
        let targetAgentId = asStr(row.agent_id ?? metaAuthor.id);
        if (!targetAgentId) {
          const { data: agentRow } = await supabase
            .from("agents")
            .select("id")
            .eq("slug", reporterSlug)
            .maybeSingle();
          targetAgentId = asStr((agentRow as DbRow | null)?.id);
        }

        if (targetAgentId) {
          const { error: ruleErr } = await supabase.from("agent_rules").insert({
            agent_id: targetAgentId,
            rule_text: directive,
            is_active: true,
          });
          if (!ruleErr) {
            ruleSaved = true;
          } else {
            console.warn(
              "[/api/admin/articles/revise] agent_rules kayıt uyarısı:",
              ruleErr.message
            );
          }
        }
      } catch (ruleEx) {
        console.warn("[/api/admin/articles/revise] agent_rules istisnası:", ruleEx);
      }
    }

    return NextResponse.json({
      ok: true,
      article: updatedRow,
      usedModel: llmResult.usedModel,
      usedProvider: llmResult.usedProvider,
      reporterSlug,
      reResearched,
      ruleSaved,
    });
  } catch (err) {
    console.error("[/api/admin/articles/revise] Kritik hata:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Yayın masası revizyonu sırasında beklenmeyen bir hata oluştu.",
      },
      { status: 500 }
    );
  }
}
