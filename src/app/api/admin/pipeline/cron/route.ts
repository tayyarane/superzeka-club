import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdmin, requireAdminOrCron } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { tryTriggerGithubNewsroomWorkflow } from "@/lib/github-dispatch";

export const maxDuration = 60;

const CRON_SETTINGS_KEY = "autonomous_cron";
const CRON_SCHEDULE = "0 */2 * * *";

interface CronSettingsValue {
  enabled: boolean;
  schedule: string;
  last_run_at: string | null;
  last_status?: string | null;
}

const DEFAULT_CRON_SETTINGS: CronSettingsValue = {
  enabled: true,
  schedule: CRON_SCHEDULE,
  last_run_at: null,
  last_status: null,
};

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("site_settings") && (msg.includes("does not exist") || msg.includes("could not find"))
  );
}

async function readCronSettings(supabase: SupabaseClient): Promise<{
  settings: CronSettingsValue;
  tableMissing: boolean;
}> {
  const { data, error } = await supabase
    .from("site_settings")
    .select("value, updated_at")
    .eq("key", CRON_SETTINGS_KEY)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return { settings: DEFAULT_CRON_SETTINGS, tableMissing: true };
    }
    console.warn("[/api/admin/pipeline/cron] site_settings okuma uyarısı:", error.message);
    return { settings: DEFAULT_CRON_SETTINGS, tableMissing: false };
  }

  const raw =
    data && typeof (data as Record<string, unknown>).value === "object"
      ? ((data as Record<string, unknown>).value as Record<string, unknown>)
      : null;

  return {
    tableMissing: false,
    settings: {
      enabled: raw?.enabled !== false,
      schedule:
        typeof raw?.schedule === "string" && raw.schedule.trim()
          ? raw.schedule.trim()
          : CRON_SCHEDULE,
      last_run_at: typeof raw?.last_run_at === "string" ? raw.last_run_at : null,
      last_status: typeof raw?.last_status === "string" ? raw.last_status : null,
    },
  };
}

async function saveCronSettings(
  supabase: SupabaseClient,
  next: CronSettingsValue
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.from("site_settings").upsert(
    {
      key: CRON_SETTINGS_KEY,
      value: next,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/**
 * Admin paneli için mevcut otonom cron durumunu döndürür.
 */
export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      {
        enabled: true,
        schedule: CRON_SCHEDULE,
        last_run_at: null,
        error: "Supabase admin bağlantısı yapılandırılmamış.",
      },
      { status: 503 }
    );
  }

  const { settings, tableMissing } = await readCronSettings(supabase);
  return NextResponse.json({
    ...settings,
    tableMissing,
  });
}

/**
 * Admin panelinden Otonom Cron anahtarını (AKTİF / DURAKLATILDI) değiştirir.
 */
export async function PATCH(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  let enabled: boolean;
  try {
    const body = (await request.json()) as { enabled?: unknown };
    if (typeof body.enabled !== "boolean") {
      return NextResponse.json(
        { error: "`enabled` boolean alanı zorunludur." },
        { status: 400 }
      );
    }
    enabled = body.enabled;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  const { settings, tableMissing } = await readCronSettings(supabase);
  if (tableMissing) {
    return NextResponse.json(
      {
        error:
          "Supabase'de `site_settings` tablosu henüz oluşturulmamış. Lütfen SQL migration'ını çalıştırın.",
      },
      { status: 500 }
    );
  }

  const updated: CronSettingsValue = {
    ...settings,
    enabled,
    schedule: CRON_SCHEDULE,
  };

  const saved = await saveCronSettings(supabase, updated);
  if (!saved.ok) {
    return NextResponse.json(
      { error: saved.error || "Cron ayarı kaydedilemedi." },
      { status: 500 }
    );
  }

  return NextResponse.json(updated);
}

/**
 * GitHub Actions (`0 *\/2 * * *`) veya Cloudflare Workers Cron Trigger tarafından tetiklenir.
 * `site_settings` tablosunu `service_role` (`getSupabaseAdminClient`) ile okur.
 * Cron duraklatıldıysa atlar; aktifse takılı işleri temizler ve bekleyen iş yoksa yeni `scan_sources` işi başlatır.
 */
export async function POST(request: Request) {
  const unauthorized = await requireAdminOrCron(request);
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  const { settings, tableMissing } = await readCronSettings(supabase);

  if (!settings.enabled) {
    return NextResponse.json({
      status: "paused",
      skipped: true,
      reason: "Otonom Cron admin panelinden duraklatıldı.",
      remainingPending: 0,
    });
  }

  // Tek Patron Kuralı: Cloudflare edge üzerinden ağır `scan_sources` başlatılmaz.
  // Yalnızca yetkili GitHub Actions dispatch denenir; yapılandırılmamışsa hafif durum döner.
  const dispatch = await tryTriggerGithubNewsroomWorkflow();
  if (dispatch.configured && dispatch.dispatched) {
    if (!tableMissing) {
      await saveCronSettings(supabase, {
        ...settings,
        last_run_at: new Date().toISOString(),
        last_status: `github_workflow_dispatched (${dispatch.repo})`,
      });
    }
    return NextResponse.json({
      status: "dispatched",
      skipped: false,
      triggeredBy: "github_workflow_dispatch",
      repo: dispatch.repo,
      workflow: dispatch.workflow,
      remainingPending: 0,
    });
  }

  return NextResponse.json({
    status: "noop_github_actions_only",
    skipped: true,
    reason:
      "Tek Patron Kuralı: Otonom haber motoru yalnızca GitHub Actions üzerinden çalışır; Cloudflare edge üzerinden scan_sources eklenmez.",
    githubDispatchConfigured: dispatch.configured,
    ...(dispatch.error ? { dispatchError: dispatch.error } : {}),
    remainingPending: 0,
  });
}
