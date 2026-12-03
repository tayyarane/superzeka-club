import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  buildXAuthorizeUrl,
  generatePkceValues,
  getXCallbackUrl,
  getXClientCredentials,
  X_OAUTH_PKCE_COOKIE,
} from "@/lib/x-client";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Yetkisiz erişim. X bağlantısı için önce /admin girişi yapın." },
      { status: 401 }
    );
  }

  const { clientId } = await getXClientCredentials();
  if (!clientId) {
    const adminUrl = new URL("/admin", request.url);
    adminUrl.searchParams.set("x", "error");
    adminUrl.searchParams.set("reason", "X_CLIENT_ID ortam değişkeni tanımlı değil.");
    return NextResponse.redirect(adminUrl);
  }

  const { codeVerifier, codeChallenge, state } = await generatePkceValues();
  const redirectUri = getXCallbackUrl();
  const authorizeUrl = buildXAuthorizeUrl({
    clientId,
    redirectUri,
    state,
    codeChallenge,
  });

  const cookieValue = JSON.stringify({
    codeVerifier,
    state,
    redirectUri,
  });

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set(X_OAUTH_PKCE_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600, // 10 dakika
  });

  return response;
}
