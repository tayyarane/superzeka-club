import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { generateAndSaveWorkshop } from "@/lib/workshop-engine";
import type { WorkshopTrack } from "@/types/content";

export const dynamic = "force-dynamic";

interface WorkshopGenerateBody {
  topic?: unknown;
  refUrl?: unknown;
  track?: unknown;
  publishMode?: unknown;
}

export async function POST(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY veya NEXT_PUBLIC_SUPABASE_URL tanımlı değil.",
      },
      { status: 503 }
    );
  }

  let body: WorkshopGenerateBody;
  try {
    body = (await request.json()) as WorkshopGenerateBody;
  } catch {
    return NextResponse.json(
      { error: "Geçersiz JSON gövdesi." },
      { status: 400 }
    );
  }

  const topic = typeof body.topic === "string" ? body.topic.trim() : "";
  const refUrl = typeof body.refUrl === "string" ? body.refUrl.trim() : "";

  if (refUrl && !/^https?:\/\/[^\s]+$/i.test(refUrl)) {
    return NextResponse.json(
      { error: "İlham linki geçerli bir http:// veya https:// URL'si olmalıdır." },
      { status: 400 }
    );
  }

  const rawTrack = typeof body.track === "string" ? body.track.trim() : "";
  const track: WorkshopTrack =
    rawTrack === "Üretim Masası" ? "Üretim Masası" : "Günlük Hayat";
  const trackExplicit =
    rawTrack === "Günlük Hayat" || rawTrack === "Üretim Masası";

  const status: "draft" | "published" =
    body.publishMode === "published" ? "published" : "draft";

  try {
    const logs: string[] = [];
    const workshop = await generateAndSaveWorkshop({
      supabase,
      topic: topic || "auto",
      track,
      trackExplicit,
      refUrl,
      status,
      logger: (line) => {
        logs.push(line);
        console.log(line);
      },
    });

    return NextResponse.json(
      {
        ok: true,
        workshop,
        logs,
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Atölye rehberi üretilirken beklenmeyen bir hata oluştu.";
    console.error("[/api/admin/workshop/generate POST] Hata:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
