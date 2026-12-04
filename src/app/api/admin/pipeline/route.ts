import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { safeAdminInsert } from "@/lib/admin-db";
import { tryTriggerGithubNewsroomWorkflow } from "@/lib/github-dispatch";

function normalizeJob(raw: Record<string, unknown>) {
  return {
    id: String(raw.id ?? ""),
    job_type: String(raw.job_type ?? raw.type ?? "unknown"),
    status: String(raw.status ?? "pending"),
    payload: raw.payload ?? {},
    result: raw.result ?? null,
    error_message:
      typeof raw.error_message === "string"
        ? raw.error_message
        : typeof raw.error === "string"
          ? raw.error
          : null,
    started_at: typeof raw.started_at === "string" ? raw.started_at : null,
    completed_at: typeof raw.completed_at === "string" ? raw.completed_at : null,
    created_at: typeof raw.created_at === "string" ? raw.created_at : null,
  };
}

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY veya NEXT_PUBLIC_SUPABASE_URL tanımlı değil.",
        jobs: [],
        counts: { pending: 0, processing: 0, completed: 0, failed: 0 },
      },
      { status: 503 }
    );
  }

  try {
    const { data, error } = await supabase
      .from("pipeline_jobs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      console.error("[/api/admin/pipeline GET] Supabase hatası:", error);
      return NextResponse.json(
        {
          error: error.message || "Kuyruk kayıtları yüklenemedi.",
          jobs: [],
          counts: { pending: 0, processing: 0, completed: 0, failed: 0 },
        },
        { status: 500 }
      );
    }

    const jobs = ((data ?? []) as Record<string, unknown>[]).map(normalizeJob);
    const counts = {
      pending: jobs.filter((j) => j.status === "pending").length,
      processing: jobs.filter((j) => j.status === "processing").length,
      completed: jobs.filter((j) => j.status === "completed").length,
      failed: jobs.filter((j) => j.status === "failed").length,
    };

    return NextResponse.json({ jobs, counts });
  } catch (err) {
    console.error("[/api/admin/pipeline GET] Beklenmeyen hata:", err);
    return NextResponse.json(
      {
        error: "Kuyruk durumu alınırken beklenmeyen hata oluştu.",
        jobs: [],
        counts: { pending: 0, processing: 0, completed: 0, failed: 0 },
      },
      { status: 500 }
    );
  }
}

export async function POST() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  try {
    // `GITHUB_PAT` ve `GITHUB_REPO` tanımlıysa doğrudan GitHub Actions motorunu tetikle
    const dispatch = await tryTriggerGithubNewsroomWorkflow();
    if (dispatch.configured && dispatch.dispatched) {
      return NextResponse.json(
        {
          dispatched: true,
          mode: "github_workflow_dispatch",
          repo: dispatch.repo,
          workflow: dispatch.workflow,
          message: `GitHub Actions haber motoru (${dispatch.repo}/${dispatch.workflow}) tetiklendi.`,
        },
        { status: 202 }
      );
    }

    const { data, error } = await safeAdminInsert(supabase, "pipeline_jobs", {
      job_type: "scan_sources",
      type: "scan_sources",
      status: "pending",
      attempts: 0,
      max_attempts: 3,
      payload: {
        triggered_by: "admin",
        triggered_at: new Date().toISOString(),
      },
    });

    if (error || !data) {
      console.error("[/api/admin/pipeline POST] Supabase hatası:", error);
      return NextResponse.json(
        { error: error?.message || "Tarama işi kuyruğa eklenemedi." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { job: normalizeJob(data as Record<string, unknown>) },
      { status: 201 }
    );
  } catch (err) {
    console.error("[/api/admin/pipeline POST] Beklenmeyen hata:", err);
    return NextResponse.json(
      { error: "Tarama işi oluşturulurken beklenmeyen hata oluştu." },
      { status: 500 }
    );
  }
}
