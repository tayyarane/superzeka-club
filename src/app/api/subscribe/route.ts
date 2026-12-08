import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getSupabaseClient } from "@/lib/supabase";
import { isHoneypotTriggered } from "@/lib/community-utils";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PUBLIC_SUCCESS_MESSAGE =
  "Kaydın başarıyla tamamlandı! Her Pazar sabahı gürültüsüz Haftalık Z Raporu gelen kutunda olacak.";

interface SubscribeBody {
  email?: unknown;
  audience_pref?: unknown;
  website?: unknown;
  company_url?: unknown;
}

function isDuplicateError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return code === "23505" || msg.includes("duplicate") || msg.includes("unique");
}

export async function POST(request: Request) {
  let body: SubscribeBody;
  try {
    body = (await request.json()) as SubscribeBody;
  } catch (err) {
    console.error("[/api/subscribe] Geçersiz JSON gövdesi:", err);
    return NextResponse.json(
      { status: "error", message: "Geçersiz istek biçimi." },
      { status: 400 }
    );
  }

  // Gizli honeypot kontrolü: bot ise veritabanına yazmadan sessizce 200 OK dön
  if (isHoneypotTriggered(body.website) || isHoneypotTriggered(body.company_url)) {
    return NextResponse.json(
      { status: "success", message: PUBLIC_SUCCESS_MESSAGE },
      { status: 200 }
    );
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const audiencePref =
    typeof body.audience_pref === "string" && body.audience_pref.trim().length > 0
      ? body.audience_pref.trim().slice(0, 40)
      : "Her İkisi";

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
        message:
          "E-posta adresin lokal önizleme modunda kaydedildi. Supabase ortam değişkenleri eklendiğinde canlı veritabanına yazılır.",
      },
      { status: 200 }
    );
  }

  try {
    const sourceTag = `kulup:${audiencePref}`.slice(0, 64);
    const { error } = await supabase
      .from("newsletter_subscribers")
      .insert({ email, source: sourceTag });

    if (error) {
      // Email enumeration koruması: mevcut kayıtlar için 409 yerine temiz 200 OK dön
      if (isDuplicateError(error)) {
        return NextResponse.json(
          {
            status: "success",
            message: PUBLIC_SUCCESS_MESSAGE,
          },
          { status: 200 }
        );
      }

      console.error("[/api/subscribe] Supabase insert hatası:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });

      return NextResponse.json(
        {
          status: "error",
          message:
            "Kayıt sırasında geçici bir sorun oluştu. Lütfen biraz sonra tekrar dene.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        status: "success",
        message: PUBLIC_SUCCESS_MESSAGE,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[/api/subscribe] Beklenmeyen sunucu hatası:", err);
    return NextResponse.json(
      {
        status: "error",
        message: "Sunucuya bağlanırken beklenmeyen bir hata oluştu. Lütfen tekrar dene.",
      },
      { status: 500 }
    );
  }
}
