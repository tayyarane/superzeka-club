import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_MAX_AGE,
  createAdminSessionToken,
  getAdminPassword,
  isAdminAuthenticated,
  verifyPasswordMatch,
} from "@/lib/admin-auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase-admin";

export async function GET() {
  const [authenticated, adminPwd, supabaseAdminConfigured] = await Promise.all([
    isAdminAuthenticated(),
    getAdminPassword(),
    isSupabaseAdminConfigured(),
  ]);
  return NextResponse.json({
    authenticated,
    adminConfigured: Boolean(adminPwd),
    supabaseAdminConfigured,
  });
}

export async function POST(request: Request) {
  const adminPassword = await getAdminPassword();
  if (!adminPassword) {
    return NextResponse.json(
      {
        error:
          "Sunucuda ADMIN_PASSWORD ortam değişkeni tanımlı değil. Cloudflare Workers veya .env.local ayarlarını kontrol edin.",
      },
      { status: 503 }
    );
  }

  let body: { password?: unknown };
  try {
    body = (await request.json()) as { password?: unknown };
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const provided = typeof body.password === "string" ? body.password : "";
  if (!provided || !(await verifyPasswordMatch(provided, adminPassword))) {
    return NextResponse.json(
      { error: "Şifre hatalı. Lütfen tekrar deneyin." },
      { status: 401 }
    );
  }

  const token = await createAdminSessionToken(adminPassword);
  const isHttps =
    process.env.NODE_ENV === "production" || request.url.startsWith("https://");

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
