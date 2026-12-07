import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getSupabaseClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export interface NewsroomPulseEvent {
  id: string;
  jobType: string;
  agentName: string;
  agentRole: string;
  stepLabel: string;
  summary: string;
  completedAt: string;
}

const DEFAULT_PUBLIC_AGENTS_COUNT = 12;
const DEFAULT_PUBLIC_SOURCES_COUNT = 100;

const REPORTER_BY_KEY: Record<string, { name: string; role: string }> = {
  defne: { name: "Defne", role: "Modeller & Kod Masası" },
  models_code: { name: "Defne", role: "Modeller & Kod Masası" },
  mert: { name: "Mert", role: "Medya & Üretim Masası" },
  media_prod: { name: "Mert", role: "Medya & Üretim Masası" },
  selin: { name: "Selin", role: "Bilim, Sağlık & Eğitim" },
  science_edu: { name: "Selin", role: "Bilim, Sağlık & Eğitim" },
  tarik: { name: "Tarık", role: "Ekonomi & Dizin Masası" },
  economy_eco: { name: "Tarık", role: "Ekonomi & Dizin Masası" },
  emre: { name: "Emre", role: "Donanım & Robotik Masası" },
  hardware_robotics: { name: "Emre", role: "Donanım & Robotik Masası" },
  zeynep: { name: "Zeynep", role: "Politika & Güvenlik Masası" },
  policy_society: { name: "Zeynep", role: "Politika & Güvenlik Masası" },
};

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function safeTitleSnippet(raw: unknown, maxLen = 92): string {
  if (typeof raw !== "string") return "";
  // Gizli URL/token/email kalıplarına karşı temiz düz başlık özeti
  const cleaned = raw
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\S+@\S+\.\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "";
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function asPositiveInt(val: unknown): number | null {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function mapJobToPublicPulseEvent(raw: Record<string, unknown>, idx: number): NewsroomPulseEvent {
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `pulse-${idx}`;
  const jobType = String(raw.job_type ?? raw.type ?? "pipeline_step").trim().toLowerCase();
  const payload = asObj(raw.payload);
  const result = asObj(raw.result);
  const completedAt =
    (typeof raw.completed_at === "string" && raw.completed_at) ||
    (typeof raw.created_at === "string" && raw.created_at) ||
    new Date().toISOString();

  const titleSnippet =
    safeTitleSnippet(result.title) ||
    safeTitleSnippet(payload.title) ||
    safeTitleSnippet(payload.topic) ||
    safeTitleSnippet(payload.headline);

  switch (jobType) {
    case "scan_sources": {
      const scanned = asPositiveInt(result.scannedSources ?? result.scanned_sources);
      const fresh = asPositiveInt(result.freshCount ?? result.fresh_count ?? result.clustersCount);
      const summary =
        scanned && fresh
          ? `${scanned} aktif kaynak tarandı; ${fresh} güncel haber sinyali kümelendi.`
          : scanned
            ? `${scanned} birincil kaynak taranarak taze AI gelişmeleri toplandı.`
            : "Küresel yapay zeka RSS ve birincil laboratuvar akışları tarandı.";
      return {
        id,
        jobType,
        agentName: "Gündem Radarı",
        agentRole: "Otonom Tarama Katmanı",
        stepLabel: "Kaynak Taraması",
        summary,
        completedAt,
      };
    }

    case "curate_and_assign": {
      const assigned = asPositiveInt(result.assignedCount ?? result.nextJobsCreated ?? result.selectedCount);
      return {
        id,
        jobType,
        agentName: "Kaan",
        agentRole: "Genel Yayın Yönetmeni",
        stepLabel: "Sabah Masası & Atama",
        summary: assigned
          ? `Gündem önceliklendirildi; ${assigned} dosya ilgili ihtisas masasına atandı.`
          : "Günün en yüksek sinyalli başlıkları seçilip 6 ihtisas masasına dağıtıldı.",
        completedAt,
      };
    }

    case "research_topic": {
      const linksCount = asPositiveInt(result.primaryLinksCount ?? result.verifiedLinksCount);
      const summary = titleSnippet
        ? `"${titleSnippet}" için birincil belge ve sayısal veriler doğrulandı.`
        : linksCount
          ? `${linksCount} birincil kaynak incelenerek kilitli araştırma dosyası çıkarıldı.`
          : "Birincil laboratuvar duyurusu, GitHub ve arXiv belgeleri doğrulandı.";
      return {
        id,
        jobType,
        agentName: "Kerem",
        agentRole: "Saha & Belge Araştırma Şefi",
        stepLabel: "Birincil Kaynak Dosyası",
        summary,
        completedAt,
      };
    }

    case "write_article": {
      const reporterKey = String(
        payload.reporter_slug ?? payload.beat ?? result.beat ?? result.reporter_slug ?? ""
      )
        .trim()
        .toLowerCase();
      const reporter = REPORTER_BY_KEY[reporterKey] ?? {
        name: "Yazar Masası",
        role: "İhtisas Muhabiri",
      };
      return {
        id,
        jobType,
        agentName: reporter.name,
        agentRole: reporter.role,
        stepLabel: "Çift Modlu Yazım",
        summary: titleSnippet
          ? `"${titleSnippet}" Sade Anlatım ve Derin Analiz modlarıyla yazıldı.`
          : "Yeni haber dosyası Sade Anlatım ve Derin Analiz olarak kaleme alındı.",
        completedAt,
      };
    }

    case "post_fact_check": {
      return {
        id,
        jobType,
        agentName: "Arda",
        agentRole: "Fact-Check Denetçisi",
        stepLabel: "Gerçeklik Denetimi",
        summary: titleSnippet
          ? `"${titleSnippet}" dosyasındaki sayılar ve kaynaklar çapraz doğrulandı.`
          : "Taslak metindeki tüm sayılar, tarihler ve alıntılar birincil belgelerle kontrol edildi.",
        completedAt,
      };
    }

    case "review_and_edit": {
      return {
        id,
        jobType,
        agentName: "Kaan",
        agentRole: "Genel Yayın Yönetmeni",
        stepLabel: "Akşam Masası & Baskı Onayı",
        summary: titleSnippet
          ? `"${titleSnippet}" K1–K6 yayın cetvelinden geçerek baskı onayı aldı.`
          : "Haber dosyası üslup ve derinlik kontrolünden geçerek yayına hazırlandı.",
        completedAt,
      };
    }

    case "generate_cover_image": {
      return {
        id,
        jobType,
        agentName: "İpek",
        agentRole: "Görsel Yönetmen",
        stepLabel: "16:9 Editoryal Görsel",
        summary: titleSnippet
          ? `"${titleSnippet}" için 16:9 kapak görseli doğrulandı ve işlendi.`
          : "Haber için birincil şema veya sıcak İsviçre dergi estetiğinde kapak görseli üretildi.",
        completedAt,
      };
    }

    case "distribute_x":
    case "publish_x": {
      return {
        id,
        jobType,
        agentName: "Ece",
        agentRole: "Sosyal Medya & Dağıtım",
        stepLabel: "Sosyal Yayın Paketi",
        summary: titleSnippet
          ? `"${titleSnippet}" için gürültüsüz X dağıtım özeti işlendi.`
          : "Onaylı dosya sosyal medya dağıtım kuyruğunda işlendi.",
        completedAt,
      };
    }

    case "growth_brief": {
      return {
        id,
        jobType,
        agentName: "Bora",
        agentRole: "Analitik & Büyüme Direktörü",
        stepLabel: "6 Masa Denge Brifingi",
        summary: "Son 7 günün okunma verileri ve 6 masa konu dengesi güncellendi.",
        completedAt,
      };
    }

    default:
      return {
        id,
        jobType,
        agentName: "Yayın Merkezi",
        agentRole: "Otonom Editoryal Hat",
        stepLabel: "Yayın Hattı Adımı",
        summary: titleSnippet
          ? `"${titleSnippet}" üzerinde editoryal işlem tamamlandı.`
          : "Otonom yayın hattı adımı başarıyla tamamlandı.",
        completedAt,
      };
  }
}

export async function GET() {
  const fallbackBody = {
    ok: true,
    activeAgentsCount: DEFAULT_PUBLIC_AGENTS_COUNT,
    activeSourcesCount: DEFAULT_PUBLIC_SOURCES_COUNT,
    updatedAt: new Date().toISOString(),
    events: [] as NewsroomPulseEvent[],
  };

  try {
    const supabase = (await getSupabaseAdminClient()) ?? (await getSupabaseClient());
    if (!supabase) {
      return NextResponse.json(fallbackBody, {
        status: 200,
        headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" },
      });
    }

    const [jobsRes, sourcesRes] = await Promise.all([
      supabase
        .from("pipeline_jobs")
        .select("id, job_type, status, payload, result, completed_at, created_at")
        .eq("status", "completed")
        .order("completed_at", { ascending: false })
        .limit(8),
      supabase
        .from("sources")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
    ]);

    const events: NewsroomPulseEvent[] =
      !jobsRes.error && Array.isArray(jobsRes.data)
        ? (jobsRes.data as Record<string, unknown>[]).map((row, idx) =>
            mapJobToPublicPulseEvent(row, idx)
          )
        : [];

    const activeSourcesCount =
      !sourcesRes.error && typeof sourcesRes.count === "number" && sourcesRes.count > 0
        ? sourcesRes.count
        : DEFAULT_PUBLIC_SOURCES_COUNT;

    return NextResponse.json(
      {
        ok: true,
        activeAgentsCount: DEFAULT_PUBLIC_AGENTS_COUNT,
        activeSourcesCount,
        updatedAt: new Date().toISOString(),
        events,
      },
      {
        status: 200,
        headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" },
      }
    );
  } catch (err) {
    console.warn(
      "[/api/newsroom/pulse] güvenli boş yanıt dönülüyor:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(fallbackBody, {
      status: 200,
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" },
    });
  }
}
