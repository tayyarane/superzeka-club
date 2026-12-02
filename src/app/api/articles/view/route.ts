import { NextResponse } from "next/server";
import { incrementArticleViews } from "@/lib/content-service";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      articleId?: unknown;
    };
    const articleId =
      typeof body.articleId === "string" ? body.articleId.trim() : "";

    if (articleId) {
      await incrementArticleViews(articleId);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
