import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getSupabaseClient } from "@/lib/supabase";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface NewsletterBody {
  email?: unknown;
  source?: unknown;
}

function isDuplicateError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return code === "23505" || msg.includes("duplicate") || msg.includes("unique");
}

function normalizeSource(raw: unknown): string {
  if (typeof raw !== "string") return "site";
  const cleaned = raw.trim().slice(0, 64);
  return cleaned.length > 0 ? cleaned : "site";
}

export async function POST(request: Request) {
  let body: NewsletterBody;
  try {
    body = (await request.json()) as NewsletterBody;
  } catch {
    return NextResponse.json(
      { status: "error", message: "Geçersiz istek biçimi." },
      { status: 400 }
    );
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const source = normalizeSource(body.source);

  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
    return NextResponse.json(
      { status: "error", message: "Lütfen geçerli bir e-posta adresi gir." },
      { status: 400 }
    );
  }

  const supabase = (await getSupabaseAdminClient()) ?? (await getSupabaseClient());

  if (!supabase) {
    return NextResponse.json(
      {
        status: "fallback",
        message: "Önizleme modunda alındı. Canlı ortamda bülten listesine kaydedilir.",
      },
      { status: 200 }
    );
  }

  try {
    const { error } = await supabase
      .from("newsletter_subscribers")
      .insert({ email, source });

    if (error) {
      if (isDuplicateError(error)) {
        return NextResponse.json(
          {
            status: "duplicate",
            message: "Bu e-posta zaten Haftalık Z Raporu listesinde.",
          },
          { status: 409 }
        );
      }

      console.error("[/api/newsletter] Supabase insert hatası:", {
        code: error.code,
        message: error.message,
        details: error.details,
      });

      return NextResponse.json(
        {
          status: "error",
          message: "Kayıt sırasında geçici bir sorun oluştu. Lütfen tekrar dene.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        status: "success",
        message: "Listeye eklendin! Haftalık Z Raporu gelen kutuna ulaşacak.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[/api/newsletter] Beklenmeyen hata:", err);
    return NextResponse.json(
      {
        status: "error",
        message: "Bağlantı hatası oluştu. Lütfen biraz sonra tekrar dene.",
      },
      { status: 500 }
    );
  }
}
