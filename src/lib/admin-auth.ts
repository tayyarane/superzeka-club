import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "sz_admin_session";
export const ADMIN_SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 gün

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

async function signValue(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return toHex(sig);
}

export function getAdminPassword(): string | null {
  const pwd = process.env.ADMIN_PASSWORD?.trim();
  return pwd && pwd.length > 0 ? pwd : null;
}

export function verifyPasswordMatch(input: string, expected: string): boolean {
  return timingSafeEqualString(input, expected);
}

export async function createAdminSessionToken(secret: string): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000).toString();
  const sig = await signValue(`sz-admin-v1:${issuedAt}`, secret);
  return `${issuedAt}.${sig}`;
}

export async function verifyAdminSessionToken(
  token: string | undefined,
  secret: string
): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [issuedAtStr, providedSig] = parts;
  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt)) return false;

  const now = Math.floor(Date.now() / 1000);
  if (now - issuedAt > ADMIN_SESSION_MAX_AGE || issuedAt > now + 60) {
    return false;
  }

  const expectedSig = await signValue(`sz-admin-v1:${issuedAtStr}`, secret);
  return timingSafeEqualString(providedSig, expectedSig);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const secret = getAdminPassword();
  if (!secret) return false;

  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token, secret);
}

/**
 * Tüm korumalı `/api/admin/*` uç noktalarının başında çağrılır.
 * Oturum geçerliyse `null`, değilse `401 Unauthorized` yanıtı döner.
 */
export async function requireAdmin(): Promise<NextResponse | null> {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Yetkisiz erişim. Lütfen yönetici girişi yapın." },
      { status: 401 }
    );
  }
  return null;
}

/**
 * Admin çerezi (`sz_admin_session`) VEYA `CRON_SECRET` başlığı (`Authorization: Bearer ...`
 * veya `x-cron-secret`) ile erişime izin verir.
 */
export async function requireAdminOrCron(
  request: Request
): Promise<NextResponse | null> {
  const env = process.env as Record<string, string | undefined>;
  const cronSecret = env["CRON_SECRET"]?.trim();

  if (cronSecret && cronSecret.length > 0) {
    const authHeader = request.headers.get("authorization")?.trim() ?? "";
    const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const headerToken = request.headers.get("x-cron-secret")?.trim() ?? "";

    if (
      (bearerToken && verifyPasswordMatch(bearerToken, cronSecret)) ||
      (headerToken && verifyPasswordMatch(headerToken, cronSecret))
    ) {
      return null;
    }
  }

  return requireAdmin();
}
