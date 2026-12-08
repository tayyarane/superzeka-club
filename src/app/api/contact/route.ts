import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { getSupabaseClient } from "@/lib/supabase";
import { isHoneypotTriggered } from "@/lib/community-utils";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ContactBody {
  name?: unknown;
  email?: unknown;
  topic?: unknown;
  message?: unknown;
  website?: unknown;
  company_url?: unknown;
}

export async function POST(request: Request) {
  let body: ContactBody;
  try {
    body = (await request.json()) as ContactBody;
  } catch {
    return NextResponse.json(
      { status: "error", message: "Geçersiz istek biçimi." },
      { status: 400 }
    );
  }

  // Gizli honeypot kontrolü: bot ise veritabanına yazmadan sessizce 200 OK dön
  if (isHoneypotTriggered(body.website) || isHoneypotTriggered(body.company_url)) {
    return NextResponse.json(
      {
        status: "success",
        message: "Mesajınız ulaştı. Yayın ekibimiz 24–48 saat içinde dönüş yapacaktır.",
      },
      { status: 200 }
    );
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 254) : "";
  const topic =
    typeof body.topic === "string" && body.topic.trim().length > 0
      ? body.topic.trim().slice(0, 80)
      : "Genel İletişim";
  const message =
    typeof body.message === "string" ? body.message.trim().slice(0, 4000) : "";

  if (!name || name.length < 2) {
    return NextResponse.json(
      { status: "error", message: "Lütfen adınızı ve soyadınızı girin." },
      { status: 400 }
    );
  }

  if (!email || !EMAIL_REGEX.test(email)) {
    return NextResponse.json(
      { status: "error", message: "Lütfen geçerli bir e-posta adresi girin." },
      { status: 400 }
    );
  }

  if (!message || message.length < 10) {
    return NextResponse.json(
      { status: "error", message: "Lütfen en az birkaç cümlelik bir mesaj yazın." },
      { status: 400 }
    );
  }

  const supabase = (await getSupabaseAdminClient()) ?? (await getSupabaseClient());

  if (!supabase) {
    return NextResponse.json(
      {
        status: "fallback",
        message:
          "Mesajınız alındı (önizleme modu). Doğrudan iletisim@superzeka.club adresine de yazabilirsiniz.",
      },
      { status: 200 }
    );
  }

  try {
    const { error } = await supabase
      .from("contact_messages")
      .insert({ name, email, topic, message });

    if (error) {
      console.error("[/api/contact] Supabase insert hatası:", {
        code: error.code,
        message: error.message,
      });
      return NextResponse.json(
        {
          status: "error",
          message:
            "Mesaj kaydedilirken geçici bir sorun oluştu. Doğrudan iletisim@superzeka.club adresine e-posta gönderebilirsiniz.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        status: "success",
        message: "Mesajınız ulaştı. Yayın ekibimiz 24–48 saat içinde dönüş yapacaktır.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[/api/contact] Beklenmeyen hata:", err);
    return NextResponse.json(
      {
        status: "error",
        message: "Bağlantı hatası oluştu. Doğrudan iletisim@superzeka.club adresine yazabilirsiniz.",
      },
      { status: 500 }
    );
  }
}
