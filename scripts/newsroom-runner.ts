import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  countReadyPendingJobs,
  enqueueJob,
  processNextPipelineJob,
  reapZombieJobs,
} from "../src/lib/pipeline-engine";

const MAX_STEPS_PER_RUN = 35;
const CRON_SETTINGS_KEY = "autonomous_cron";

/**
 * Lokal geliştirme için `.env.local` dosyasını yalnızca mevcut olmayan env değişkenleri için yükler.
 * GitHub Actions ortamında secrets doğrudan `process.env` üzerinden gelir ve asla ezilmez.
 */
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

function createServiceSupabase(): SupabaseClient {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!url || !serviceKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL (veya SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY tanımlı olmalıdır."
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

async function readAutonomousEnabled(
  supabase: SupabaseClient
): Promise<{ enabled: boolean; existingValue: Record<string, unknown> }> {
  const { data, error } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", CRON_SETTINGS_KEY)
    .maybeSingle();

  if (error || !data) {
    return { enabled: true, existingValue: { enabled: true, schedule: "0 */2 * * *" } };
  }

  const val =
    data && typeof (data as Record<string, unknown>).value === "object"
      ? ((data as Record<string, unknown>).value as Record<string, unknown>)
      : {};

  return {
    enabled: val.enabled !== false,
    existingValue: val,
  };
}

async function updateCronSettingsStatus(
  supabase: SupabaseClient,
  existingValue: Record<string, unknown>,
  lastStatus: string
): Promise<void> {
  await supabase
    .from("site_settings")
    .upsert(
      {
        key: CRON_SETTINGS_KEY,
        value: {
          ...existingValue,
          enabled: existingValue.enabled !== false,
          schedule:
            typeof existingValue.schedule === "string"
              ? existingValue.schedule
              : "0 */2 * * *",
          last_run_at: new Date().toISOString(),
          last_status: lastStatus,
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    )
    .then(({ error }) => {
      if (error) {
        console.warn("[newsroom-runner] site_settings güncelleme uyarısı:", error.message);
      }
    });
}

async function main(): Promise<void> {
  loadLocalEnvIfPresent();

  const runStartedAt = Date.now();
  const forceRun =
    process.argv.includes("--force") ||
    process.env.FORCE_NEWSROOM_RUN === "true" ||
    process.env.GITHUB_EVENT_NAME === "workflow_dispatch";
  const workerId = `gha-newsroom-${process.env.GITHUB_RUN_ID ?? Date.now()}`;

  console.log("=================================================================");
  console.log(`SüperZeka.club Otonom Haber Motoru v2 Başlatıldı (${workerId})`);
  console.log(`Başlangıç: ${new Date().toISOString()} | force=${forceRun}`);
  console.log("=================================================================");

  const supabase = createServiceSupabase();

  // 1) Admin panelindeki "Otonom Cron: AKTİF / DURAKLATILDI" kontrolü
  const { enabled, existingValue } = await readAutonomousEnabled(supabase);
  if (!enabled && !forceRun) {
    console.log("⏸ Otonom Cron admin panelinden duraklatılmış; tur atlandı.");
    return;
  }

  // 2) Her çalışma başında Sıfır Zombi Reaper'ı çalıştır
  const reaped = await reapZombieJobs(supabase);
  console.log(
    `[reaper] Kurtarılan zombi -> pending: ${reaped.recoveredToPending}, failed: ${reaped.markedFailed}`
  );

  // 3) Hazır bekleyen iş yoksa yeni `scan_sources` başlat
  const initialPending = await countReadyPendingJobs(supabase);
  if (initialPending === 0) {
    const scanJob = await enqueueJob(supabase, "scan_sources", {
      triggered_by: process.env.GITHUB_ACTIONS ? "github_actions_v2" : "local_runner_v2",
      worker_id: workerId,
      triggered_at: new Date().toISOString(),
    });
    console.log(`[queue] Yeni scan_sources işi kuyruğa alındı (id=${String(scanJob.id ?? "")})`);
  } else {
    console.log(`[queue] Kuyrukta hazır ${initialPending} bekleyen iş bulundu; kaldığı yerden devam ediliyor.`);
  }

  await updateCronSettingsStatus(supabase, existingValue, `running (${workerId})`);

  // 4) Kuyruktaki tüm hazır işleri güvenlik tavanı (35 adım) içinde erit
  let stepsExecuted = 0;
  let completedCount = 0;
  let retryingCount = 0;
  let failedCount = 0;

  while (stepsExecuted < MAX_STEPS_PER_RUN) {
    const stepNo = stepsExecuted + 1;
    const outcome = await processNextPipelineJob(supabase, {
      lockedBy: workerId,
      skipReap: stepNo > 1, // Reaper zaten başta çalıştı
    });

    if (outcome.status === "idle") {
      console.log(`[loop] Kuyruk tamamen boşaldı (toplam ${stepsExecuted} adım).`);
      break;
    }

    stepsExecuted += 1;
    const sec = outcome.durationMs ? (outcome.durationMs / 1000).toFixed(1) : "0.0";

    if (outcome.status === "completed") {
      completedCount += 1;
      const msg =
        typeof outcome.result?.message === "string" ? outcome.result.message : "";
      console.log(
        `✅ [${stepNo}/${MAX_STEPS_PER_RUN}] ${outcome.jobType} (${sec}s${
          outcome.modelUsed ? ` | ${outcome.modelUsed}` : ""
        }) | kalan=${outcome.remainingPending}`
      );
      if (msg) console.log(`   ↳ ${msg}`);
    } else if (outcome.status === "retrying") {
      retryingCount += 1;
      console.warn(
        `⏳ [${stepNo}/${MAX_STEPS_PER_RUN}] ${outcome.jobType} geçici hata ile 5 dk sonraya ertelendi (${sec}s): ${outcome.error}`
      );
    } else {
      failedCount += 1;
      console.error(
        `❌ [${stepNo}/${MAX_STEPS_PER_RUN}] ${outcome.jobType} başarısız (${sec}s): ${outcome.error}`
      );
    }

    if (outcome.remainingPending === 0) {
      break;
    }
  }

  // Son güvenlik zombi taraması: hiçbir adım `processing` durumunda kalmasın
  await reapZombieJobs(supabase);

  const totalSec = ((Date.now() - runStartedAt) / 1000).toFixed(1);
  const summaryLine = `v2_done: steps=${stepsExecuted} ok=${completedCount} retry=${retryingCount} fail=${failedCount} (${totalSec}s)`;

  await updateCronSettingsStatus(supabase, existingValue, summaryLine);

  console.log("=================================================================");
  console.log(`Tur Tamamlandı: ${summaryLine}`);
  console.log("=================================================================");

  // Yalnızca hiç başarılı adım yokken kalıcı hata yaşandıysa exit(1) ile uyar
  if (failedCount > 0 && completedCount === 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("[newsroom-runner] Kritik motor hatası:", err);
  process.exit(1);
});
