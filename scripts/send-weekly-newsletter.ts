import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSiteUrl } from "../src/lib/site-url";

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
  dryRun: boolean;
  help: boolean;
} {
  let dryRun =
    String(process.env.DRY_RUN ?? "").toLowerCase() === "true" ||
    String(process.env.DRY_RUN ?? "") === "1";
  let help = false;

  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--dry-run" || arg === "--dry_run") {
      dryRun = true;
    }
  }

  return { dryRun, help };
}

function printUsage(): void {
  console.log(`
SüperZeka.club — Otonom "Haftalık Z Raporu" Bülten Motoru

Kullanım:
  npm run newsroom:newsletter
  npm run newsroom:newsletter -- --dry-run

Davranış:
  1) Son 7 günün en çok okunan 5 Nabız dosyasını, en güncel 1 Atölye rehberini
     ve öne çıkan 1 Dizin aracını Supabase'ten çeker.
  2) Kaan (GYY) + Ece (Dağıtım) sesinde, İsviçre dergi estetiğinde inline CSS'li
     karanlık/aydınlık uyumlu HTML bülten üretir.
  3) RESEND_API_KEY + NEWSLETTER_FROM_EMAIL tanımlıysa ve --dry-run kapalıysa
     newsletter_subscribers listesindeki abonelere Resend API ile gönderir.
  4) Anahtarlar yoksa veya --dry-run açıksa HTML önizlemesini site_settings
     ('latest_z_report_preview') içine kaydedip konsola özet basar.
`);
}

type DbRow = Record<string, unknown>;

interface DigestArticle {
  slug: string;
  title: string;
  summary: string;
  category: string;
  views: number;
  publishedAt: string;
  url: string;
}

interface DigestWorkshop {
  slug: string;
  title: string;
  summary: string;
  track: string;
  duration: string;
  url: string;
}

interface DigestTool {
  slug: string;
  name: string;
  maker: string;
  tagline: string;
  pricing: string;
  turkishScore: number;
  turkishNote: string;
  url: string;
  detailUrl: string;
}

function asStr(val: unknown, fallback = ""): string {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : fallback;
}

function asNum(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function isWorkshopRow(row: DbRow): boolean {
  const section = asStr(row.section ?? row.type ?? row.kind).toLocaleLowerCase("tr-TR");
  if (["atolye", "atölye", "workshop", "guide", "rehber"].includes(section)) {
    return true;
  }
  if (["nabiz", "nabız", "news", "haber"].includes(section)) {
    return false;
  }
  const cat = asStr(row.category).toLocaleLowerCase("tr-TR");
  return ["günlük hayat", "üretim masası", "atölye", "atolye"].includes(cat);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createAdminSupabaseFromEnv(): SupabaseClient {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortam değişkenleri zorunludur."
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

function formatWeekDateRange(): { editionLabel: string; dateLabel: string } {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fmt = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
  });
  const yearFmt = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return {
    editionLabel: `${fmt.format(weekAgo)} – ${yearFmt.format(now)}`,
    dateLabel: yearFmt.format(now),
  };
}

async function fetchWeeklyContent(supabase: SupabaseClient, siteUrl: string): Promise<{
  topNews: DigestArticle[];
  latestWorkshop: DigestWorkshop | null;
  featuredTool: DigestTool | null;
}> {
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const { data: articleRows, error: artErr } = await supabase
    .from("articles")
    .select("*")
    .eq("status", "published")
    .limit(120);

  if (artErr) {
    throw new Error(`Makaleler okunamadı: ${artErr.message}`);
  }

  const rows = (articleRows ?? []) as DbRow[];
  const newsRows = rows.filter((r) => !isWorkshopRow(r) && asStr(r.slug).length > 0);
  const workshopRows = rows.filter((r) => isWorkshopRow(r) && asStr(r.slug).length > 0);

  const recentNews = newsRows.filter((r) => {
    const dt = new Date(asStr(r.published_at ?? r.created_at)).getTime();
    return Number.isFinite(dt) && dt >= sevenDaysAgoMs;
  });

  // Son 7 günde yeterli dosya varsa sadece onlardan seç, 5'ten azsa en güncellerle tamamla
  const pool = recentNews.length >= 5 ? recentNews : newsRows;
  const sortedNews = [...pool].sort((a, b) => {
    const viewsDiff = asNum(b.views, 0) - asNum(a.views, 0);
    if (viewsDiff !== 0) return viewsDiff;
    const da = new Date(asStr(a.published_at ?? a.created_at, "1970-01-01")).getTime();
    const db = new Date(asStr(b.published_at ?? b.created_at, "1970-01-01")).getTime();
    return db - da;
  });

  const topNews: DigestArticle[] = sortedNews.slice(0, 5).map((r) => {
    const slug = asStr(r.slug);
    const simpleObj =
      r.simple && typeof r.simple === "object"
        ? (r.simple as Record<string, unknown>)
        : null;
    const summary = asStr(
      r.one_liner ?? r.summary_simple ?? simpleObj?.tldr ?? r.subtitle ?? r.summary,
      "Haftanın öne çıkan doğrulanmış yapay zeka dosyası."
    ).slice(0, 220);
    return {
      slug,
      title: asStr(r.title, "SüperZeka Dosyası"),
      summary,
      category: asStr(r.category, "Nabız"),
      views: asNum(r.views, 0),
      publishedAt: asStr(r.published_at ?? r.created_at),
      url: `${siteUrl}/nabiz/${slug}`,
    };
  });

  const sortedWorkshops = [...workshopRows].sort((a, b) => {
    const da = new Date(asStr(a.published_at ?? a.created_at, "1970-01-01")).getTime();
    const db = new Date(asStr(b.published_at ?? b.created_at, "1970-01-01")).getTime();
    return db - da;
  });

  let latestWorkshop: DigestWorkshop | null = null;
  if (sortedWorkshops[0]) {
    const w = sortedWorkshops[0];
    const slug = asStr(w.slug);
    const metaObj =
      w.agent_meta && typeof w.agent_meta === "object"
        ? (w.agent_meta as Record<string, unknown>)
        : null;
    latestWorkshop = {
      slug,
      title: asStr(w.title, "Haftanın Atölye Rehberi"),
      summary: asStr(
        w.summary_simple ?? w.subtitle ?? w.summary,
        "Adım adım uygulamalı Türkçe yapay zeka rehberi."
      ).slice(0, 220),
      track: asStr(w.track ?? metaObj?.track ?? w.category, "Günlük Hayat"),
      duration: asStr(w.duration ?? metaObj?.duration, "10 Dakika"),
      url: `${siteUrl}/atolye/${slug}`,
    };
  }

  let featuredTool: DigestTool | null = null;
  const { data: toolRows } = await supabase
    .from("tools")
    .select("*")
    .eq("status", "published")
    .limit(50);

  if (Array.isArray(toolRows) && toolRows.length > 0) {
    const sortedTools = [...(toolRows as DbRow[])].sort((a, b) => {
      const featDiff = (b.featured_on_home ? 1 : 0) - (a.featured_on_home ? 1 : 0);
      if (featDiff !== 0) return featDiff;
      return asNum(b.turkish_score, 0) - asNum(a.turkish_score, 0);
    });
    const t = sortedTools[0];
    const slug = asStr(t.slug);
    if (slug) {
      featuredTool = {
        slug,
        name: asStr(t.name, "AI Aracı"),
        maker: asStr(t.maker, "Bağımsız"),
        tagline: asStr(t.tagline, "Türkçe testlerinden geçen yapay zeka aracı."),
        pricing: asStr(t.pricing, "Freemium"),
        turkishScore: asNum(t.turkish_score, 9.0),
        turkishNote: asStr(t.turkish_note, "Türkçe performansı yüksek."),
        url: asStr(t.url, `${siteUrl}/dizin/${slug}`),
        detailUrl: `${siteUrl}/dizin/${slug}`,
      };
    }
  }

  return { topNews, latestWorkshop, featuredTool };
}

function buildNewsletterHtml(params: {
  siteUrl: string;
  editionLabel: string;
  topNews: DigestArticle[];
  latestWorkshop: DigestWorkshop | null;
  featuredTool: DigestTool | null;
}): { subject: string; html: string; text: string } {
  const { siteUrl, editionLabel, topNews, latestWorkshop, featuredTool } = params;

  const leadHeadline = topNews[0]?.title
    ? topNews[0].title.slice(0, 58)
    : "Haftanın Gürültüsüz 5 AI Gelişmesi";
  const subject = `Haftalık Z Raporu: ${leadHeadline} — SüperZeka.club`;

  const newsBlocksHtml = topNews
    .map((item, idx) => {
      const num = String(idx + 1).padStart(2, "0");
      return `
        <tr>
          <td style="padding:18px 24px;border-bottom:1px solid #d9d5ca;">
            <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#ff4500;margin-bottom:6px;">
              ${num} / ${escapeHtml(item.category)}
            </div>
            <a href="${escapeHtml(item.url)}" style="display:block;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:19px;font-weight:700;line-height:1.25;color:#0d0d0d;text-decoration:none;margin-bottom:8px;">
              ${escapeHtml(item.title)}
            </a>
            <p style="margin:0 0 10px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.65;color:#4a4843;">
              ${escapeHtml(item.summary)}
            </p>
            <a href="${escapeHtml(item.url)}" style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#0d0d0d;text-decoration:none;border-bottom:2px solid #ff4500;padding-bottom:2px;">
              Sade Anlatım &amp; Derin Analizi Oku →
            </a>
          </td>
        </tr>`;
    })
    .join("");

  const workshopHtml = latestWorkshop
    ? `
      <tr>
        <td style="padding:22px 24px;background-color:#0b0b0e;color:#f7f6f2;border-bottom:1px solid #26252b;">
          <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#ff4500;margin-bottom:8px;">
            02 / HAFTANIN ATÖLYE REHBERİ • ${escapeHtml(latestWorkshop.track)} • ${escapeHtml(latestWorkshop.duration)}
          </div>
          <a href="${escapeHtml(latestWorkshop.url)}" style="display:block;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:20px;font-weight:700;line-height:1.25;color:#f7f6f2;text-decoration:none;margin-bottom:8px;">
            ${escapeHtml(latestWorkshop.title)}
          </a>
          <p style="margin:0 0 14px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.65;color:#c5c3bc;">
            ${escapeHtml(latestWorkshop.summary)}
          </p>
          <a href="${escapeHtml(latestWorkshop.url)}" style="display:inline-block;background-color:#ff4500;color:#ffffff;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;text-decoration:none;padding:10px 16px;">
            Adım Adım Uygula →
          </a>
        </td>
      </tr>`
    : "";

  const toolHtml = featuredTool
    ? `
      <tr>
        <td style="padding:22px 24px;background-color:#fbfaf7;border-bottom:1px solid #d9d5ca;">
          <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#ff4500;margin-bottom:6px;">
            03 / DİZİN SEÇKİSİ • TÜRKÇE PUANI ${featuredTool.turkishScore.toFixed(1)}/10
          </div>
          <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:18px;font-weight:700;color:#0d0d0d;margin-bottom:4px;">
            ${escapeHtml(featuredTool.name)} <span style="font-weight:400;font-size:13px;color:#76736b;">(${escapeHtml(featuredTool.maker)} • ${escapeHtml(featuredTool.pricing)})</span>
          </div>
          <p style="margin:0 0 8px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#4a4843;">
            ${escapeHtml(featuredTool.tagline)} — ${escapeHtml(featuredTool.turkishNote)}
          </p>
          <a href="${escapeHtml(featuredTool.detailUrl)}" style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#0d0d0d;text-decoration:none;border-bottom:2px solid #ff4500;padding-bottom:2px;">
            Türkçe İnceleme &amp; Karşılaştırma →
          </a>
        </td>
      </tr>`
    : "";

  const html = `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#eeece5;color:#0d0d0d;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#eeece5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background-color:#f7f6f2;border:1px solid #b8b3a6;">
          <!-- Swiss Masthead -->
          <tr>
            <td style="background-color:#0b0b0e;color:#f7f6f2;padding:22px 24px;border-bottom:3px solid #ff4500;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:20px;font-weight:800;letter-spacing:-0.03em;color:#f7f6f2;">
                    <span style="display:inline-block;width:10px;height:10px;background-color:#ff4500;margin-right:8px;vertical-align:middle;"></span>SüperZeka<span style="color:#ff4500;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:15px;">.club</span>
                  </td>
                  <td align="right" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;letter-spacing:0.14em;text-transform:uppercase;color:#a1a1aa;">
                    HAFTALIK Z RAPORU
                  </td>
                </tr>
              </table>
              <div style="margin-top:12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#d4d4d8;">
                ${escapeHtml(editionLabel)} • 100+ BİRİNCİL KAYNAK • 12 UZMAN AJAN
              </div>
            </td>
          </tr>

          <!-- Kaan + Ece Editoryal Giriş -->
          <tr>
            <td style="padding:22px 24px;background-color:#fbfaf7;border-bottom:1px solid #d9d5ca;">
              <p style="margin:0 0 8px 0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#ff4500;">
                KAAN (GYY) &amp; ECE'DEN PAZAR NOTU
              </p>
              <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.7;color:#272622;">
                Günaydın. Geride bıraktığımız 7 günde 6 ihtisas masamız 100+ birincil kaynağı taradı, gürültüyü ve PR şişirmelerini eledi. İşte kahven soğumadan okuyabileceğin en çok okunan 5 doğrulanmış dosya, haftanın uygulamalı atölye rehberi ve Dizin seçkimiz.
              </p>
            </td>
          </tr>

          <!-- Bölüm 01: En Çok Okunan 5 Nabız -->
          <tr>
            <td style="padding:12px 24px;background-color:#eeece5;border-bottom:1px solid #d9d5ca;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#0d0d0d;">
              01 / HAFTANIN EN ÇOK OKUNAN 5 NABIZ DOSYASI
            </td>
          </tr>
          ${newsBlocksHtml}

          <!-- Bölüm 02: Atölye -->
          ${workshopHtml}

          <!-- Bölüm 03: Dizin -->
          ${toolHtml}

          <!-- Kapanış & Kolofon -->
          <tr>
            <td style="padding:22px 24px;background-color:#f7f6f2;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.7;color:#76736b;">
              <div style="margin-bottom:8px;color:#0d0d0d;font-weight:700;">
                SüperZeka.club — Gürültüsüz Yapay Zeka Gazeteciliği
              </div>
              <div>
                <a href="${escapeHtml(siteUrl)}/nabiz" style="color:#ff4500;text-decoration:none;">Nabız</a> ·
                <a href="${escapeHtml(siteUrl)}/atolye" style="color:#ff4500;text-decoration:none;">Atölye</a> ·
                <a href="${escapeHtml(siteUrl)}/dizin" style="color:#ff4500;text-decoration:none;">Dizin</a> ·
                <a href="${escapeHtml(siteUrl)}/kulup" style="color:#ff4500;text-decoration:none;">Kulüp</a> ·
                <a href="https://x.com/SuperZekaClub" style="color:#0d0d0d;text-decoration:none;">@SuperZekaClub</a>
              </div>
              <div style="margin-top:10px;font-size:10px;color:#76736b;">
                Bu bülteni SüperZeka.club Haftalık Z Raporu listesine kayıtlı olduğunuz için alıyorsunuz. Abonelikten çıkmak için bu e-postayı "ÇIK" yazarak yanıtlayabilirsiniz.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines: string[] = [
    `SÜPERZEKA.CLUB — HAFTALIK Z RAPORU (${editionLabel})`,
    `100+ birincil kaynak • 12 uzman ajan`,
    "",
    "01 / HAFTANIN EN ÇOK OKUNAN 5 NABIZ DOSYASI",
    ...topNews.map(
      (n, i) => `${i + 1}. ${n.title}\n   ${n.summary}\n   Oku: ${n.url}`
    ),
    "",
  ];

  if (latestWorkshop) {
    textLines.push(
      `02 / HAFTANIN ATÖLYE REHBERİ (${latestWorkshop.track} • ${latestWorkshop.duration})`,
      `${latestWorkshop.title}`,
      `${latestWorkshop.summary}`,
      `Uygula: ${latestWorkshop.url}`,
      ""
    );
  }

  if (featuredTool) {
    textLines.push(
      `03 / DİZİN SEÇKİSİ (${featuredTool.turkishScore.toFixed(1)}/10)`,
      `${featuredTool.name} (${featuredTool.maker} • ${featuredTool.pricing})`,
      `${featuredTool.tagline} — ${featuredTool.turkishNote}`,
      `İncele: ${featuredTool.detailUrl}`,
      ""
    );
  }

  textLines.push(`Tüm yayınlar: ${siteUrl}`);

  return {
    subject,
    html,
    text: textLines.join("\n"),
  };
}

async function fetchSubscribers(supabase: SupabaseClient): Promise<string[]> {
  const { data, error } = await supabase
    .from("newsletter_subscribers")
    .select("email")
    .order("created_at", { ascending: false })
    .limit(5000);

  if (error) {
    console.warn(`[Z-Raporu] newsletter_subscribers okuma uyarısı: ${error.message}`);
    return [];
  }

  const unique = new Set<string>();
  for (const row of (data ?? []) as Array<{ email?: unknown }>) {
    if (typeof row.email === "string") {
      const clean = row.email.trim().toLowerCase();
      if (clean.includes("@") && clean.includes(".")) {
        unique.add(clean);
      }
    }
  }
  return Array.from(unique);
}

async function sendViaResend(params: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: params.from,
      to: [params.to],
      subject: params.subject,
      html: params.html,
      text: params.text,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      ok: false,
      error: `HTTP ${res.status}: ${errText.slice(0, 200)}`,
    };
  }

  const json = (await res.json().catch(() => ({}))) as { id?: string };
  return { ok: true, id: json.id };
}

async function savePreviewToSiteSettings(
  supabase: SupabaseClient,
  payload: Record<string, unknown>
): Promise<void> {
  const { error } = await supabase.from("site_settings").upsert(
    {
      key: "latest_z_report_preview",
      value: payload,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );

  if (error) {
    console.warn(
      `[Z-Raporu] site_settings (latest_z_report_preview) kayıt uyarısı: ${error.message}`
    );
  }
}

async function main(): Promise<void> {
  loadLocalEnvIfPresent();
  const { dryRun, help } = parseCliArgs(process.argv.slice(2));

  if (help) {
    printUsage();
    return;
  }

  const siteUrl = getSiteUrl();
  const { editionLabel } = formatWeekDateRange();
  const supabase = createAdminSupabaseFromEnv();

  console.log(`\n[Haftalık Z Raporu] Hazırlanıyor (${editionLabel}) | dry_run=${dryRun}`);

  const [{ topNews, latestWorkshop, featuredTool }, subscribers] = await Promise.all([
    fetchWeeklyContent(supabase, siteUrl),
    fetchSubscribers(supabase),
  ]);

  if (topNews.length === 0) {
    throw new Error("Bülten için yayınlanmış Nabız dosyası bulunamadı.");
  }

  const { subject, html, text } = buildNewsletterHtml({
    siteUrl,
    editionLabel,
    topNews,
    latestWorkshop,
    featuredTool,
  });

  const resendApiKey = process.env.RESEND_API_KEY?.trim() || "";
  const fromEmail = process.env.NEWSLETTER_FROM_EMAIL?.trim() || "";
  const canSendLive = !dryRun && Boolean(resendApiKey) && Boolean(fromEmail);

  let sentCount = 0;
  let failedCount = 0;

  if (canSendLive) {
    console.log(
      `[Haftalık Z Raporu] Resend API ile ${subscribers.length} aboneye gönderim başlıyor...`
    );
    for (const email of subscribers) {
      const outcome = await sendViaResend({
        apiKey: resendApiKey,
        from: fromEmail,
        to: email,
        subject,
        html,
        text,
      });
      if (outcome.ok) {
        sentCount += 1;
      } else {
        failedCount += 1;
        console.warn(`  ! Gönderim hatası (${email}): ${outcome.error}`);
      }
      // Resend rate-limit nezaketi (250 ms)
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  await savePreviewToSiteSettings(supabase, {
    subject,
    edition_label: editionLabel,
    generated_at: new Date().toISOString(),
    dry_run: !canSendLive,
    resend_configured: Boolean(resendApiKey && fromEmail),
    subscriber_count: subscribers.length,
    sent_count: sentCount,
    failed_count: failedCount,
    top_articles: topNews.map((n) => ({
      slug: n.slug,
      title: n.title,
      views: n.views,
    })),
    workshop_slug: latestWorkshop?.slug ?? null,
    featured_tool_slug: featuredTool?.slug ?? null,
    html,
    text,
  });

  console.log(`\n=============================================================`);
  console.log(`✓ HAFTALIK Z RAPORU ${canSendLive ? "GÖNDERİLDİ" : "ÖNİZLEME KAYDEDİLDİ"}`);
  console.log(`  Konu         : ${subject}`);
  console.log(`  Dönem        : ${editionLabel}`);
  console.log(`  Nabız (Top 5): ${topNews.length} dosya`);
  console.log(`  Atölye       : ${latestWorkshop ? latestWorkshop.title : "Yok"}`);
  console.log(`  Dizin Seçkisi: ${featuredTool ? featuredTool.name : "Yok"}`);
  console.log(`  Abone Sayısı : ${subscribers.length}`);
  if (canSendLive) {
    console.log(`  Resend Sonuç : ${sentCount} gönderildi, ${failedCount} hata`);
  } else {
    console.log(
      `  Mod          : Önizleme (site_settings.latest_z_report_preview güncellendi)`
    );
  }
  console.log(`=============================================================\n`);
}

main().catch((err) => {
  console.error(
    "[Haftalık Z Raporu] KRİTİK HATA:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
