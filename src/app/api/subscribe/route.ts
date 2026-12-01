import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface SubscribeBody {
  email?: unknown;
  audience_pref?: unknown;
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

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const audience_pref =
    typeof body.audience_pref === "string" && body.audience_pref.trim().length > 0
      ? body.audience_pref.trim()
      : "Herkes İçin";

  if (!email || !EMAIL_REGEX.test(email)) {
    return NextResponse.json(
      { status: "error", message: "Lütfen geçerli bir e-posta adresi gir." },
      { status: 400 }
    );
  }

  const supabase = await getSupabaseClient();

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
    // ÖNEMLİ: `subscribers` tablosunda yalnızca INSERT RLS izni olduğu için
    // kesinlikle `.select()` çağrılmamalıdır.
    const { error } = await supabase
      .from("subscribers")
      .insert({ email, audience_pref });

    if (error) {
      if (isDuplicateError(error)) {
        return NextResponse.json(
          {
            status: "duplicate",
            message: "Bu e-posta zaten kulübe kayıtlı.",
          },
          { status: 409 }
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
        message:
          "Kaydın başarıyla tamamlandı! Her Pazar sabahı gürültüsüz yapay zeka özetin gelen kutunda olacak.",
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
