import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  ALL_BEAT_KEYS,
  BEAT_DESCRIPTORS,
  type BeatKey,
  parseBeatKey,
} from "../src/lib/editorial-desks";
import {
  executeEditorReview,
  executeGenerateCoverImage,
  executePostFactCheck,
  executeResearchTopic,
  executeWriteArticle,
} from "../src/lib/pipeline-engine";
import type { ResearchDossier } from "../src/lib/researcher";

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
  url: string;
  desk: string;
  title: string;
  help: boolean;
} {
  let url = "";
  let desk = "auto";
  let title = "";
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--url" && argv[i + 1]) {
      url = argv[++i].trim();
    } else if (arg.startsWith("--url=")) {
      url = arg.slice("--url=".length).trim();
    } else if (arg === "--desk" && argv[i + 1]) {
      desk = argv[++i].trim();
    } else if (arg.startsWith("--desk=")) {
      desk = arg.slice("--desk=".length).trim();
    } else if (arg === "--title" && argv[i + 1]) {
      title = argv[++i].trim();
    } else if (arg.startsWith("--title=")) {
      title = arg.slice("--title=".length).trim();
    }
  }

  return { url, desk, title, help };
}

function printUsage(): void {
  console.log(`
SüperZeka.club — Tek Haberlik "Altın Örnek" Laboratuvar Scripti

Kullanım:
  npm run newsroom:test-single -- --url "<HABER_URL>" --desk "<desk|auto>"

Parametreler:
  --url    (zorunlu) İncelenecek birincil haber / makale / duyuru URL'si
  --desk   (opsiyonel, varsayılan: auto) 6 ihtisas masasından biri:
           ${ALL_BEAT_KEYS.join(" | ")} | auto
  --title  (opsiyonel) Başlık ipucu; verilmezse URL sayfasından otomatik çıkarılır

Akış (Otomasyon ve X dağıtımı açılmaz; makale yalnızca 'draft' kaydedilir):
  1) Kerem (5 Kutulu Kilitli Dossier + <600 krk Kill Switch)
  2) İlgili İhtisas Yazarı (Defne/Mert/Selin/Tarık/Emre/Zeynep)
  3) Arda (Bağımsız T1–T2 Doğrulama)
  4) Kaan Akşam Masası (Bağımsız K1–K6 Cetvel + Cerrahi Revizyon / Copy-Edit)
  5) İpek (Birincil Resmi Kanıt veya 16:9 Editoryal Kapak)
`);
}

function inferBeatFromContent(url: string, text: string): BeatKey {
  const sample = `${url} ${text}`.toLowerCase();
  if (
    /\b(nvidia|blackwell|rubin|gpu|asic|tpu|rocm|cuda|chip|semiconductor|robot|humanoid|actuator|boston dynamics|figure|watt|datacenter|edge device|npu)\b/.test(
      sample
    )
  ) {
    return "hardware_robotics";
  }
  if (
    /\b(policy|regulation|eu ai act|copyright|lawsuit|alignment|safety|cybersecurity|pentest|red team|governance|privacy|congress|senate|eff|oecd)\b/.test(
      sample
    )
  ) {
    return "policy_society";
  }
  if (
    /\b(video generation|image generation|audio|voice|3d|vfx|cinema|studio|runway|sora|veo|midjourney|flux|comfyui|elevenlabs|music|blender)\b/.test(
      sample
    )
  ) {
    return "media_prod";
  }
  if (
    /\b(nature|science|clinical|medical|biology|protein|alphafold|mathematics|theorem|university|peer-reviewed|preprint|education|drug discovery)\b/.test(
      sample
    )
  ) {
    return "science_edu";
  }
  if (
    /\b(funding|series [a-e]|valuation|acquisition|revenue|arr|pricing|saas|ipo|enterprise market|antitrust|billion deal|unit economics)\b/.test(
      sample
    )
  ) {
    return "economy_eco";
  }
  return "models_code";
}

function createServiceSupabase(): SupabaseClient {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!url || !serviceKey || url.includes("your-project-id")) {
    throw new Error(
      "Geçerli NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortam değişkenleri gereklidir."
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function printDossierSummary(dossier: ResearchDossier): void {
  console.log("\n┌─── [BİRİM 2: KEREM — 5 KUTULU KİLİTLİ DOSSIER] ───────────────────────");
  console.log(`│ Doğrulanmış Toplam Karakter : ${dossier.totalVerifiedChars}`);
  console.log(`│ Grounding Durumu            : ${dossier.groundingStatus}${dossier.groundingModel ? ` (${dossier.groundingModel})` : ""}`);
  console.log(`│ Okunan Birincil Sayfalar    : ${dossier.fetchedPrimaryUrls.join(", ") || "Yok"}`);
  console.log(`│ KUTU 1 (Ham Gerçekler)      : ${dossier.box1_facts_chronology.length} madde`);
  for (const f of dossier.box1_facts_chronology.slice(0, 4)) {
    console.log(`│   • ${f}`);
  }
  console.log(
    `│ KUTU 2 (Doğrulanmış Sayılar): ${
      dossier.box2_verified_numbers === "VERİ YOK"
        ? "VERİ YOK (Tablo Yasaklı)"
        : `${dossier.box2_verified_numbers.length} madde`
    }`
  );
  if (Array.isArray(dossier.box2_verified_numbers)) {
    for (const n of dossier.box2_verified_numbers.slice(0, 5)) {
      console.log(`│   • ${n}`);
    }
  }
  console.log(`│ KUTU 3 (Mekanizma/Kısıt)    : ${dossier.box3_mechanism_constraints.length} madde`);
  console.log(`│ KUTU 4 (Birincil Linkler)   : ${dossier.box4_primary_links.length} link`);
  for (const l of dossier.box4_primary_links) {
    console.log(`│   • [${l.kind}] ${l.url}`);
  }
  console.log(`│ KUTU 5 (Telifsiz Medya)     : ${dossier.box5_official_media.length} görsel`);
  for (const m of dossier.box5_official_media) {
    console.log(`│   • (${m.sourceName}) ${m.imageUrl}`);
  }
  console.log("└────────────────────────────────────────────────────────────────────────");
}

async function main(): Promise<void> {
  loadLocalEnvIfPresent();

  const { url, desk, title, help } = parseCliArgs(process.argv.slice(2));
  if (help || !url) {
    printUsage();
    process.exit(help ? 0 : 1);
  }

  const supabase = createServiceSupabase();
  let sourceHost = "Birincil Kaynak";
  try {
    sourceHost = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    throw new Error(`Geçersiz URL: ${url}`);
  }

  const seedTitle = title || `${sourceHost} — Tek Haber Laboratuvar Dosyası`;

  console.log("=========================================================================");
  console.log("SüperZeka.club — Tek Haberlik 'Altın Örnek' Laboratuvarı");
  console.log(`URL  : ${url}`);
  console.log(`Masa : ${desk}`);
  console.log("Mod  : Yalnızca DRAFT (Otomasyon & X paylaşımı kapalı)");
  console.log("=========================================================================");

  // 1) KEREM — 5 Kutulu Kilitli Dossier
  const researchOut = await executeResearchTopic(
    supabase,
    {
      story: {
        title: seedTitle,
        url,
        source_name: sourceHost,
        summary: seedTitle,
      },
    },
    { skipEnqueue: true }
  );

  const dossier = researchOut.dossier;
  printDossierSummary(dossier);

  if (dossier.killedByInsufficientSources) {
    console.error(`\n🛑 KEREM KILL SWITCH TETİKLENDİ:\n   ${dossier.killReason}`);
    return;
  }

  // Masa seçimi (explicit veya auto)
  const resolvedBeat: BeatKey =
    desk.toLowerCase() === "auto"
      ? inferBeatFromContent(
          url,
          `${dossier.topicTitle} ${dossier.groundingSummary} ${dossier.primarySourceExcerpt.slice(0, 1200)}`
        )
      : (parseBeatKey(desk) ?? "models_code");

  const beatInfo = BEAT_DESCRIPTORS[resolvedBeat];
  console.log(
    `\n▶ Seçilen Masa: ${beatInfo.deskLabel} (${resolvedBeat}) → Yazar: ${beatInfo.defaultReporterName}`
  );

  const story = {
    title: dossier.box1_facts_chronology[0]?.slice(0, 140) || seedTitle,
    url,
    source_name: sourceHost,
    summary: dossier.groundingSummary || dossier.primarySourceExcerpt.slice(0, 320),
    beat: resolvedBeat,
    section: "nabiz" as const,
    audience: "herkes" as const,
    editorial_angle: "Tek haber altın örnek incelemesi — somut kanıt ve sıfır gürültü.",
  };

  // 2) İLGİLİ İHTİSAS YAZARI (İlk Taslak)
  console.log(`\n⏳ [BİRİM 3] ${beatInfo.defaultReporterName} yazıyor...`);
  let writeOut = await executeWriteArticle(
    supabase,
    {
      story,
      research_dossier: dossier,
      revision_count: 0,
    },
    { skipEnqueue: true }
  );

  if (!writeOut.articleId) {
    console.warn(`\n⚠️ Yazım atlandı: ${String(writeOut.result.message ?? "")}`);
    return;
  }

  const articleId = writeOut.articleId;
  console.log(`✅ [BİRİM 3] ${String(writeOut.result.message ?? "")}`);
  console.log(`   Model: ${writeOut.modelUsed ?? "—"} | Article ID: ${articleId}`);

  // 3) ARDA (Bağımsız T1–T2) + 4) KAAN (Bağımsız K1–K6)
  const runQualityGates = async (revisionCount: number) => {
    console.log(`\n⏳ [BİRİM 4] Arda (T1–T2) bağımsız doğrulama yapıyor (tur ${revisionCount})...`);
    const ardaOut = await executePostFactCheck(
      supabase,
      {
        article_id: articleId,
        slug: writeOut.articleSlug,
        story,
        research_dossier: dossier,
        primary_source_text: writeOut.primarySourceText ?? dossier.primarySourceExcerpt,
        internal_link_candidates_count: writeOut.internalLinkCandidatesCount ?? 0,
        revision_count: revisionCount,
      },
      { skipEnqueue: true }
    );

    console.log("┌─── [ARDA T1–T2 DOĞRULAMA RAPORU] ──────────────────────────────────────");
    console.log(`│ T1_zero_hallucination : ${ardaOut.ardaReport.T1_zero_hallucination.status} — ${ardaOut.ardaReport.T1_zero_hallucination.evidence}`);
    console.log(`│ T2_table_honesty      : ${ardaOut.ardaReport.T2_table_honesty.status} — ${ardaOut.ardaReport.T2_table_honesty.evidence}`);
    console.log(`│ Model                 : ${ardaOut.modelUsed ?? "—"}`);
    console.log("└────────────────────────────────────────────────────────────────────────");

    console.log(`\n⏳ [BİRİM 5] Kaan Akşam Masası (K1–K6) baskı cetvelini okuyor (tur ${revisionCount})...`);
    const kaanOut = await executeEditorReview(
      supabase,
      {
        article_id: articleId,
        slug: writeOut.articleSlug,
        story,
        research_dossier: dossier,
        arda_report: ardaOut.ardaReport,
        internal_link_candidates_count: writeOut.internalLinkCandidatesCount ?? 0,
        revision_count: revisionCount,
      },
      { skipEnqueue: true }
    );

    const k = kaanOut.kaanReport;
    console.log("┌─── [KAAN K1–K6 SİYAH-BEYAZ BASKI CETVELİ] ─────────────────────────────");
    console.log(`│ K1_layer_separation        : ${k.K1_layer_separation.status} — ${k.K1_layer_separation.reason}`);
    console.log(`│ K2_simple_structure_jargon : ${k.K2_simple_structure_jargon.status} — ${k.K2_simple_structure_jargon.reason}`);
    console.log(`│ K3_cliche_hygiene          : ${k.K3_cliche_hygiene.status} — ${k.K3_cliche_hygiene.reason}`);
    console.log(`│ K4_desk_fingerprint        : ${k.K4_desk_fingerprint.status} — ${k.K4_desk_fingerprint.reason}`);
    console.log(`│ K5_concrete_critique       : ${k.K5_concrete_critique.status} — ${k.K5_concrete_critique.reason}`);
    console.log(`│ K6_seo_packaging           : ${k.K6_seo_packaging.status} — ${k.K6_seo_packaging.reason}`);
    console.log(`│ Karar                      : ${kaanOut.decision} (copyEdited=${kaanOut.copyEdited})`);
    console.log(`│ Model                      : ${kaanOut.modelUsed ?? "—"}`);
    console.log("└────────────────────────────────────────────────────────────────────────");

    return { ardaOut, kaanOut };
  };

  let { kaanOut } = await runQualityGates(0);

  // Cerrahi Revizyon gerekiyorsa aynı koşu içinde 1 kez uygula ve tekrar Arda → Kaan'a ver
  if (kaanOut.decision === "surgical_revision") {
    console.log(`\n🔧 [CERRAHİ REVİZYON] ${kaanOut.failedChecks.length} FAIL maddesiyle yazara dönülüyor...`);

    const { data: currentDraft } = await supabase
      .from("articles")
      .select("title, summary_simple, one_liner, daily_impact, content, technical_summary, technical_content, verdict")
      .eq("id", articleId)
      .maybeSingle();

    writeOut = await executeWriteArticle(
      supabase,
      {
        story,
        research_dossier: dossier,
        revision_count: 1,
        revision_article_id: articleId,
        failed_checks: kaanOut.failedChecks,
        previous_article: currentDraft ?? {},
      },
      { skipEnqueue: true }
    );
    console.log(`✅ [CERRAHİ REVİZYON] ${String(writeOut.result.message ?? "")}`);

    const secondPass = await runQualityGates(1);
    kaanOut = secondPass.kaanOut;
  }

  // 5) İPEK — Hibrit Kapak (yalnızca onaylandıysa; X'e asla gönderilmez!)
  let coverUrl = "Üretilmedi (taslakta tutuldu)";
  if (kaanOut.decision === "approved" || kaanOut.decision === "approved_with_copy_edit") {
    console.log("\n⏳ [BİRİM 6] İpek hibrit kapak görselini hazırlıyor...");
    const coverOut = await executeGenerateCoverImage(
      supabase,
      {
        article_id: articleId,
        slug: writeOut.articleSlug,
        beat: resolvedBeat,
        desk_label: beatInfo.deskLabel,
        official_media: dossier.box5_official_media,
        is_tier1_primary: dossier.isOriginalTier1Primary,
      },
      { attempts: 1, maxAttempts: 1 },
      { skipEnqueue: true }
    );
    coverUrl = String(coverOut.result.coverImage ?? "—");
    console.log(`✅ [BİRİM 6] ${String(coverOut.result.message ?? "")}`);
  } else {
    console.log("\n⏸ [BİRİM 6] Kaan makaleyi taslakta (draft) tuttuğu için kapak adımı atlandı.");
  }

  console.log("\n=========================================================================");
  console.log("ALTIN ÖRNEK LABORATUVAR ÖZETİ (Yalnızca DRAFT — X Paylaşımı Yapılmadı)");
  console.log(`• Article ID : ${articleId}`);
  console.log(`• Slug       : ${writeOut.articleSlug ?? "—"}`);
  console.log(`• Masa/Yazar : ${beatInfo.deskLabel} (${beatInfo.defaultReporterName})`);
  console.log(`• Final Karar: ${kaanOut.decision}`);
  console.log(`• Kapak URL  : ${coverUrl}`);
  console.log(`• İnceleme   : /admin paneli → Yazılar (Taslaklar) sekmesinden inceleyebilirsiniz.`);
  console.log("=========================================================================");
}

main().catch((err) => {
  console.error("\n❌ [test-single-story] Hata:", err);
  process.exit(1);
});
