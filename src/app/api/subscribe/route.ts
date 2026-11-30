import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface SubscribeBody {
  email?: unknown;
  preference?: unknown;
}

function isDuplicateError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return code === "23505" || msg.includes("duplicate") || msg.includes("unique");
}

function isMissingColumnError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "42703" ||
    code === "PGRST204" ||
    (msg.includes("column") && msg.includes("does not exist")) ||
    msg.includes("schema cache")
  );
}

export async function POST(request: Request) {
  let body: SubscribeBody;
  try {
    body = (await request.json()) as SubscribeBody;
  } catch {
    return NextResponse.json(
      { status: "error", message: "Geçersiz istek biçimi." },
      { status: 400 }
    );
  }

  const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const preference =
    typeof body.preference === "string" && body.preference.trim().length > 0
      ? body.preference.trim()
      : "gunluk";

  if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
    return NextResponse.json(
      { status: "error", message: "Lütfen geçerli bir e-posta adresi gir." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseClient();

  if (!supabase) {
    return NextResponse.json(
      {
        status: "fallback",
        message:
          "E-posta adresin lokal önizleme modunda kaydedildi. Supabase değişkenleri eklendiğinde gerçek veritabanına yazılacak.",
      },
      { status: 200 }
    );
  }

  try {
    let { error } = await supabase
      .from("subscribers")
      .insert({ email: rawEmail, preference });

    // Eğer subscribers tablosunda opsiyonel `preference` sütunu yoksa yalnızca `email` ile tekrar dene
    if (error && isMissingColumnError(error)) {
      const retry = await supabase.from("subscribers").insert({ email: rawEmail });
      error = retry.error;
    }

    if (error) {
      if (isDuplicateError(error)) {
        return NextResponse.json(
          {
            status: "duplicate",
            message:
              "Bu e-posta adresi zaten SüperZeka.club bülteninde kayıtlı. Haftalık özetimiz Pazar sabahı gelen kutunda olacak.",
          },
          { status: 409 }
        );
      }

      return NextResponse.json(
        {
          status: "error",
          message: "Kayıt sırasında geçici bir sorun oluştu. Lütfen biraz sonra tekrar dene.",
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
  } catch {
    return NextResponse.json(
      {
        status: "error",
        message: "Sunucuya bağlanırken beklenmeyen bir hata oluştu. Lütfen tekrar dene.",
      },
      { status: 500 }
    );
  }
}
