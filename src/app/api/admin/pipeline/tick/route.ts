import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminOrCron } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { processNextPipelineJob } from "@/lib/pipeline-engine";

export const maxDuration = 60;

async function handleTick(request: Request) {
  const unauthorized = await requireAdminOrCron(request);
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  try {
    const outcome = await processNextPipelineJob(supabase, {
      lockedBy: "admin_http_tick",
    });

    if (
      outcome.status === "completed" &&
      (outcome.jobType === "write_article" ||
        outcome.jobType === "post_fact_check" ||
        outcome.jobType === "editor_review" ||
        outcome.jobType === "generate_cover_image" ||
        outcome.jobType === "generate_distribution")
    ) {
      revalidatePath("/", "layout");
    }

    if (outcome.status === "idle") {
      return NextResponse.json({
        status: "idle",
        message: "Kuyrukta bekleyen iş yok.",
        remainingPending: 0,
      });
    }

    if (outcome.status === "failed") {
      return NextResponse.json(
        {
          status: "failed",
          jobId: outcome.jobId,
          jobType: outcome.jobType,
          durationMs: outcome.durationMs,
          error: outcome.error,
          remainingPending: outcome.remainingPending,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      status: outcome.status,
      jobId: outcome.jobId,
      jobType: outcome.jobType,
      modelUsed: outcome.modelUsed,
      durationMs: outcome.durationMs,
      result: outcome.result,
      error: outcome.error,
      nextJobsCreated: outcome.nextJobsCreated ?? 0,
      remainingPending: outcome.remainingPending,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Kuyruk adımı çalıştırılamadı.";
    console.error("[/api/admin/pipeline/tick] Beklenmeyen hata:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return handleTick(request);
}

export async function GET(request: Request) {
  return handleTick(request);
}
