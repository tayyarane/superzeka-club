import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { safeAdminUpdate } from "@/lib/admin-db";
import { slugifyTr } from "@/lib/slugify";
import {
  buildAgentAvatarPrompt,
  extensionForMimeType,
  generateImageWithIpek,
  uploadImageToSupabaseStorage,
} from "@/lib/ai/image-gen";

interface GenerateAvatarBody {
  agentId?: unknown;
  force?: unknown;
  seasonTheme?: unknown;
}

/**
 * Cloudflare Workers timeout dostu ekip avatarı üretim uç noktası.
 * Her çağrıda YALNIZCA 1 ajan için İpek üzerinden 1:1 editoryal portre üretir,
 * Supabase Storage'a yükler ve `agents.avatar_url` sütununu günceller.
 */
export async function POST(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase admin bağlantısı yapılandırılmamış." },
      { status: 503 }
    );
  }

  let requestedAgentId = "";
  let forceRegenerate = false;
  let seasonTheme = "";
  try {
    const body = (await request.json().catch(() => ({}))) as GenerateAvatarBody;
    if (typeof body.agentId === "string") {
      requestedAgentId = body.agentId.trim();
    }
    forceRegenerate = body.force === true;
    if (typeof body.seasonTheme === "string") {
      seasonTheme = body.seasonTheme.replace(/\s+/g, " ").trim().slice(0, 260);
    }
  } catch {
    // Boş body kabul edilir; sıradaki eksik avatarlı ajan seçilir
  }

  const { data: rawAgents, error: fetchErr } = await supabase
    .from("agents")
    .select("*")
    .order("created_at", { ascending: true });

  if (fetchErr) {
    console.error("[/api/admin/agents/generate-avatars POST] agents okunamadı:", fetchErr);
    return NextResponse.json(
      { error: fetchErr.message || "Ajan kadrosu okunamadı." },
      { status: 500 }
    );
  }

  const allAgents = (rawAgents ?? []) as Record<string, unknown>[];
  const hasAvatar = (row: Record<string, unknown>) =>
    typeof row.avatar_url === "string" && row.avatar_url.trim().length > 0;

  const missingAgents = allAgents.filter((row) => !hasAvatar(row));

  const target = requestedAgentId
    ? allAgents.find((row) => String(row.id ?? "") === requestedAgentId)
    : forceRegenerate
      ? allAgents[0]
      : missingAgents[0];

  if (!target) {
    return NextResponse.json({
      status: "done",
      message: requestedAgentId
        ? "İstenen ajan bulunamadı."
        : "Tüm ajanların avatarı zaten mevcut.",
      remainingMissing: 0,
    });
  }

  const agentId = String(target.id ?? "");
  const agentSlug = String(target.slug ?? "ajan").trim() || "ajan";
  const agentName = String(target.name ?? agentSlug).trim();
  const agentRole = typeof target.role === "string" ? target.role.trim() : "";
  const agentDesk = typeof target.desk === "string" ? target.desk.trim() : "";

  try {
    const prompt = buildAgentAvatarPrompt({
      slug: agentSlug,
      name: agentName,
      role: agentRole,
      desk: agentDesk,
      seasonTheme: seasonTheme || undefined,
    });

    const generated = await generateImageWithIpek({
      prompt,
      aspectRatio: "1:1",
    });

    const safeSlug = slugifyTr(agentSlug || agentName) || agentId.slice(0, 10);
    const ext = extensionForMimeType(generated.mimeType);
    const storagePath = `avatars/${safeSlug}-${Date.now()}.${ext}`;

    const uploaded = await uploadImageToSupabaseStorage(supabase, {
      path: storagePath,
      bytes: generated.bytes,
      mimeType: generated.mimeType,
    });

    const { error: updateErr } = await safeAdminUpdate(supabase, "agents", agentId, {
      avatar_url: uploaded.publicUrl,
      updated_at: new Date().toISOString(),
    });

    if (updateErr) {
      throw new Error(
        `Avatar yüklendi ancak agents.avatar_url güncellenemedi: ${updateErr.message}`
      );
    }

    // `safeAdminUpdate` eksik sütunu sessizce ayıkladıysa kullanıcıya net uyar
    const { data: verifyRow } = await supabase
      .from("agents")
      .select("avatar_url")
      .eq("id", agentId)
      .maybeSingle();

    if (
      !verifyRow ||
      typeof (verifyRow as Record<string, unknown>).avatar_url !== "string" ||
      !(verifyRow as Record<string, unknown>).avatar_url
    ) {
      throw new Error(
        "agents tablosunda `avatar_url` sütunu bulunamadı. Lütfen SQL migration'ını Supabase'de çalıştırın."
      );
    }

    try {
      revalidatePath("/", "layout");
    } catch {
      // ignore
    }

    const remainingMissing = missingAgents.filter(
      (row) => String(row.id ?? "") !== agentId
    ).length;

    return NextResponse.json({
      status: "generated",
      message: `${generated.agentName}, ${agentName} için avatar üretti.`,
      agent: {
        id: agentId,
        slug: agentSlug,
        name: agentName,
        avatar_url: uploaded.publicUrl,
      },
      usedProvider: generated.usedProvider,
      usedModel: generated.usedModel,
      bucket: uploaded.bucket,
      storagePath: uploaded.path,
      force: forceRegenerate,
      seasonTheme: seasonTheme || null,
      remainingMissing,
    });
  } catch (err) {
    const errorMsg =
      err instanceof Error ? err.message : "Avatar üretilirken beklenmeyen hata oluştu.";
    console.error(
      `[/api/admin/agents/generate-avatars POST] ${agentName} (${agentSlug}) hatası:`,
      err
    );
    return NextResponse.json(
      {
        error: `${agentName}: ${errorMsg}`,
        agentId,
        agentName,
        remainingMissing: missingAgents.length,
      },
      { status: 500 }
    );
  }
}
