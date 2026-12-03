import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import {
  getXAutomationStatus,
  setXAutoPostEnabled,
  X_PROVIDER_KEY,
} from "@/lib/x-client";

export const dynamic = "force-dynamic";

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  const status = await getXAutomationStatus(supabase);
  return NextResponse.json(status);
}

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

  let autoPostEnabled: boolean;
  try {
    const body = (await request.json()) as { autoPostEnabled?: unknown };
    if (typeof body.autoPostEnabled !== "boolean") {
      return NextResponse.json(
        { error: "`autoPostEnabled` boolean alanı zorunludur." },
        { status: 400 }
      );
    }
    autoPostEnabled = body.autoPostEnabled;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  const updated = await setXAutoPostEnabled(supabase, autoPostEnabled);
  if (!updated.ok) {
    return NextResponse.json(
      { error: updated.error || "X otomatik paylaşım ayarı güncellenemedi." },
      { status: 400 }
    );
  }

  const status = await getXAutomationStatus(supabase);
  return NextResponse.json(status);
}

export async function DELETE() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  const { error } = await supabase
    .from("integration_tokens")
    .delete()
    .eq("provider", X_PROVIDER_KEY);

  if (error) {
    return NextResponse.json(
      { error: error.message || "X bağlantısı kaldırılamadı." },
      { status: 500 }
    );
  }

  const status = await getXAutomationStatus(supabase);
  return NextResponse.json(status);
}
