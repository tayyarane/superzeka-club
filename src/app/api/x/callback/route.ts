import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import {
  exchangeXAuthCodeAndSave,
  getXCallbackUrl,
  X_OAUTH_PKCE_COOKIE,
} from "@/lib/x-client";

export const dynamic = "force-dynamic";

function redirectToAdmin(
  request: Request,
  status: "connected" | "error",
  reason?: string
): NextResponse {
  const target = new URL("/admin", request.url);
  target.searchParams.set("x", status);
  if (reason) {
    target.searchParams.set("reason", reason.slice(0, 180));
  }
  const response = NextResponse.redirect(target);
  response.cookies.set(X_OAUTH_PKCE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return redirectToAdmin(
      request,
      "error",
      "Yönetici oturumu bulunamadı. Lütfen /admin girişi yapıp tekrar deneyin."
    );
  }

  const url = new URL(request.url);
  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    const desc = url.searchParams.get("error_description") || oauthError;
    return redirectToAdmin(request, "error", `X yetkilendirme iptal edildi: ${desc}`);
  }

  const code = url.searchParams.get("code")?.trim();
  const state = url.searchParams.get("state")?.trim();
  if (!code || !state) {
    return redirectToAdmin(request, "error", "X dönüşünde code veya state eksik.");
  }

  const cookieStore = await cookies();
  const rawPkce = cookieStore.get(X_OAUTH_PKCE_COOKIE)?.value;
  if (!rawPkce) {
    return redirectToAdmin(
      request,
      "error",
      "PKCE doğrulama çerezi bulunamadı veya süresi doldu. Tekrar bağlanmayı deneyin."
    );
  }

  let parsed: { codeVerifier?: string; state?: string; redirectUri?: string };
  try {
    parsed = JSON.parse(rawPkce) as {
      codeVerifier?: string;
      state?: string;
      redirectUri?: string;
    };
  } catch {
    return redirectToAdmin(request, "error", "Geçersiz PKCE çerezi.");
  }

  if (!parsed.codeVerifier || !parsed.state || parsed.state !== state) {
    return redirectToAdmin(request, "error", "OAuth state doğrulaması eşleşmedi.");
  }

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return redirectToAdmin(
      request,
      "error",
      "Supabase service_role istemcisi yapılandırılmamış."
    );
  }

  const outcome = await exchangeXAuthCodeAndSave({
    supabase,
    code,
    codeVerifier: parsed.codeVerifier,
    redirectUri: parsed.redirectUri || getXCallbackUrl(),
  });

  if (!outcome.ok) {
    console.error("[/api/x/callback] Token exchange hatası:", outcome.error);
    return redirectToAdmin(request, "error", outcome.error);
  }

  return redirectToAdmin(request, "connected");
}
