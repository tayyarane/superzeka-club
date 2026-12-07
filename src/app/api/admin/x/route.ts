import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import {
  getXAutomationStatus,
  setXAutoPostEnabled,
  updateXAutomationSettings,
  X_PROVIDER_KEY,
  type XPostFormat,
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

interface PatchXBody {
  autoPostEnabled?: unknown;
  x_post_format?: unknown;
  postFormat?: unknown;
  daily_limit?: unknown;
  dailyLimit?: unknown;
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

  let body: PatchXBody;
  try {
    body = (await request.json()) as PatchXBody;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON verisi." }, { status: 400 });
  }

  const hasAutoPost = typeof body.autoPostEnabled === "boolean";
  const rawFormat = body.x_post_format ?? body.postFormat;
  const hasFormat = typeof rawFormat === "string" && rawFormat.trim().length > 0;
  const rawLimit = body.daily_limit ?? body.dailyLimit;
  const hasLimit = rawLimit !== undefined && rawLimit !== null && rawLimit !== "";

  if (!hasAutoPost && !hasFormat && !hasLimit) {
    return NextResponse.json(
      {
        error:
          "En az bir ayar alanı (`autoPostEnabled`, `x_post_format` veya `daily_limit`) gönderilmelidir.",
      },
      { status: 400 }
    );
  }

  let parsedFormat: XPostFormat | undefined;
  if (hasFormat) {
    const trimmed = String(rawFormat).trim();
    if (trimmed !== "single_image_clean_reply" && trimmed !== "single_card") {
      return NextResponse.json(
        {
          error:
            "`x_post_format` yalnızca `single_image_clean_reply` veya `single_card` olabilir.",
        },
        { status: 400 }
      );
    }
    parsedFormat = trimmed;
  }

  let parsedLimit: number | undefined;
  if (hasLimit) {
    const num = Number(rawLimit);
    if (!Number.isInteger(num) || num < 1 || num > 20) {
      return NextResponse.json(
        { error: "`daily_limit` 1 ile 20 arasında bir tam sayı olmalıdır." },
        { status: 400 }
      );
    }
    parsedLimit = num;
  }

  if (hasAutoPost) {
    const updatedAuto = await setXAutoPostEnabled(
      supabase,
      body.autoPostEnabled as boolean
    );
    if (!updatedAuto.ok) {
      return NextResponse.json(
        { error: updatedAuto.error || "X otomatik paylaşım ayarı güncellenemedi." },
        { status: 400 }
      );
    }
  }

  if (parsedFormat !== undefined || parsedLimit !== undefined) {
    const updatedSettings = await updateXAutomationSettings(supabase, {
      xPostFormat: parsedFormat,
      dailyLimit: parsedLimit,
    });
    if (!updatedSettings.ok) {
      return NextResponse.json(
        { error: updatedSettings.error || "X format/kota ayarları güncellenemedi." },
        { status: 500 }
      );
    }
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
