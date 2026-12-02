import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  fetchLiveGeminiImageModels,
  fetchLiveGeminiModels,
  pickDefaultFlashModel,
} from "@/lib/gemini-models";
import { getEnv } from "@/lib/env";

export async function GET(request: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const apiKey = await getEnv("GEMINI_API_KEY");
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Sunucuda GEMINI_API_KEY ortam değişkeni tanımlı değil. Cloudflare Workers veya .env.local ayarlarına Gemini API anahtarınızı ekleyin.",
        models: [],
        defaultModel: null,
      },
      { status: 503 }
    );
  }

  const url = new URL(request.url);
  const forceRefresh = url.searchParams.get("refresh") === "1";

  const [{ models, error, status }, { models: imageModels }] = await Promise.all([
    fetchLiveGeminiModels(apiKey, { forceRefresh }),
    fetchLiveGeminiImageModels(apiKey, { forceRefresh }),
  ]);

  if (error) {
    console.error("[/api/admin/agent/models GET] Gemini hatası:", error);
    return NextResponse.json(
      { error, models: [], imageModels: [], defaultModel: null },
      { status: status === 401 || status === 403 ? status : 502 }
    );
  }

  return NextResponse.json({
    models,
    imageModels,
    defaultModel: pickDefaultFlashModel(models),
  });
}
