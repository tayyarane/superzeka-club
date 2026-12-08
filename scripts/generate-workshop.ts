import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { generateAndSaveWorkshop } from "../src/lib/workshop-engine";
import type { WorkshopTrack } from "../src/types/content";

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
  topic: string;
  track: WorkshopTrack;
  trackExplicit: boolean;
  refUrl: string;
  status: "draft" | "published";
  help: boolean;
} {
  let topic = "";
  let rawTrack = "";
  let refUrl = "";
  let status: "draft" | "published" = "draft";
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--topic" && argv[i + 1]) {
      topic = argv[++i].trim();
    } else if (arg.startsWith("--topic=")) {
      topic = arg.slice("--topic=".length).trim();
    } else if (arg === "--track" && argv[i + 1]) {
      rawTrack = argv[++i].trim();
    } else if (arg.startsWith("--track=")) {
      rawTrack = arg.slice("--track=".length).trim();
    } else if (arg === "--ref-url" && argv[i + 1]) {
      refUrl = argv[++i].trim();
    } else if (arg.startsWith("--ref-url=")) {
      refUrl = arg.slice("--ref-url=".length).trim();
    } else if (arg === "--publish") {
      status = "published";
    }
  }

  const normalized = rawTrack.toLocaleLowerCase("tr-TR");
  const trackExplicit = Boolean(normalized && normalized !== "auto");
  const track: WorkshopTrack =
    normalized.includes("üretim") || normalized.includes("uretim")
      ? "Üretim Masası"
      : "Günlük Hayat";

  return { topic, track, trackExplicit, refUrl, status, help };
}

function printUsage(): void {
  console.log(`
SüperZeka.club — 02 Atölye Hikayeli Uygulamalı Rehber Üretim Motoru v3

Kullanım:
  npm run newsroom:workshop -- --topic "<REHBER KONUSU | auto>" --track "Günlük Hayat" [--ref-url "https://..."] [--publish]

Parametreler:
  --topic    (opsiyonel, varsayılan: "auto") Konu verilmezse son 7 günün trendleri + Atölye Hafızası ile taze konu seçilir
  --track    (opsiyonel, varsayılan: "auto") "Günlük Hayat" | "Üretim Masası" | "auto"
  --ref-url  (opsiyonel) Örnek / ilham alınacak proje veya makale linki (Kerem ile taranır)
  --publish  (opsiyonel) Taslak yerine doğrudan yayına alır (varsayılan: draft)
`);
}

function createAdminSupabaseFromEnv(): SupabaseClient {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY ortam değişkenleri tanımlı olmalıdır."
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

async function main(): Promise<void> {
  loadLocalEnvIfPresent();
  const parsedArgs = parseCliArgs(process.argv.slice(2));

  if (parsedArgs.help) {
    printUsage();
    return;
  }

  const supabase = createAdminSupabaseFromEnv();

  const result = await generateAndSaveWorkshop({
    supabase,
    topic: parsedArgs.topic,
    track: parsedArgs.track,
    trackExplicit: parsedArgs.trackExplicit,
    refUrl: parsedArgs.refUrl,
    status: parsedArgs.status,
  });

  console.log(`\n=============================================================`);
  console.log(
    `✓ HİKAYELİ ATÖLYE REHBERİ HAZIR (status = '${result.status}')`
  );
  console.log(`  ID     : ${result.id}`);
  console.log(`  Slug   : ${result.slug}`);
  console.log(`  Section: atolye`);
  console.log(`  Kulvar : ${result.track}`);
  console.log(`  Başlık : ${result.title}`);
  console.log(`  Model  : ${result.writerModel}`);
  console.log(`  Kapak  : ${result.coverImage} (${result.coverModel})`);
  if (result.refUrl) {
    console.log(`  İlham  : ${result.refUrl}`);
  }
  console.log(`  Önizle : ${result.previewUrl}`);
  console.log(`=============================================================\n`);
}

main().catch((err) => {
  console.error(
    "[Atölye Motoru] KRİTİK HATA:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
