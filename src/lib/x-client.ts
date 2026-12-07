import type { SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";
import { getSiteUrl, toAbsoluteUrl } from "@/lib/site-url";
import { safeAdminUpdate } from "@/lib/admin-db";

export const X_PROVIDER_KEY = "x";
export const X_OAUTH_PKCE_COOKIE = "sz_x_oauth_pkce";
export const X_OAUTH_SCOPES =
  "tweet.read tweet.write users.read media.write offline.access";
export const X_DAILY_AUTO_LIMIT = 8;
export type XPostFormat = "single_image_clean_reply" | "single_card";
export const DEFAULT_X_POST_FORMAT: XPostFormat = "single_image_clean_reply";
const X_SETTINGS_KEYS = ["x_automation", "social_distribution"] as const;

const X_AUTHORIZE_URL = "https://x.com/i/oauth2/authorize";
const X_TOKEN_URL = "https://api.x.com/2/oauth2/token";
const X_USERS_ME_URL = "https://api.x.com/2/users/me";
const X_MEDIA_UPLOAD_URL = "https://api.x.com/2/media/upload";
const X_TWEETS_URL = "https://api.x.com/2/tweets";

const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000; // 5 dakika
const X_HTTP_TIMEOUT_MS = 25_000;
const MAX_MEDIA_BYTES = 5 * 1024 * 1024; // 5 MB

export interface XTokenRow {
  provider: string;
  access_token: string;
  refresh_token: string | null;
  expires_at: string;
  account_handle: string | null;
  auto_post_enabled: boolean;
  updated_at: string;
}

export interface XAutomationStatus {
  configured: boolean;
  connected: boolean;
  accountHandle: string | null;
  autoPostEnabled: boolean;
  postedToday: number;
  dailyLimit: number;
  postFormat?: XPostFormat;
  tokenExpiresAt: string | null;
  updatedAt: string | null;
  tableMissing?: boolean;
}

export interface PublishToXResult {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  error?: string;
  tweetId?: string;
  replyTweetId?: string | null;
  tweetUrl?: string;
  mediaUploaded?: boolean;
  accountHandle?: string | null;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function encodeBasicAuth(clientId: string, clientSecret: string): string {
  const raw = `${clientId}:${clientSecret}`;
  const bytes = new TextEncoder().encode(raw);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function getXCallbackUrl(): string {
  return `${getSiteUrl()}/api/x/callback`;
}

export async function generatePkceValues(): Promise<{
  codeVerifier: string;
  codeChallenge: string;
  state: string;
}> {
  const verifierBytes = new Uint8Array(32);
  crypto.getRandomValues(verifierBytes);
  const codeVerifier = base64UrlEncode(verifierBytes);

  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier)
  );
  const codeChallenge = base64UrlEncode(new Uint8Array(digest));

  const stateBytes = new Uint8Array(24);
  crypto.getRandomValues(stateBytes);
  const state = base64UrlEncode(stateBytes);

  return { codeVerifier, codeChallenge, state };
}

export function buildXAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL(X_AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("scope", X_OAUTH_SCOPES);
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function getXClientCredentials(): Promise<{
  clientId: string | null;
  clientSecret: string | null;
}> {
  const [clientId, clientSecret] = await Promise.all([
    getEnv("X_CLIENT_ID"),
    getEnv("X_CLIENT_SECRET"),
  ]);
  return {
    clientId: clientId ?? null,
    clientSecret: clientSecret ?? null,
  };
}

function isMissingTokensTableError(
  error: { code?: string; message?: string } | null
): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    (msg.includes("integration_tokens") &&
      (msg.includes("does not exist") || msg.includes("could not find")))
  );
}

interface XTokenApiResponse {
  token_type?: string;
  expires_in?: number;
  access_token?: string;
  scope?: string;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

async function requestXTokenEndpoint(
  formParams: Record<string, string>,
  clientId: string,
  clientSecret: string | null
): Promise<
  | {
      ok: true;
      accessToken: string;
      refreshToken: string | null;
      expiresAtIso: string;
    }
  | { ok: false; error: string }
> {
  const body = new URLSearchParams(formParams);
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };

  if (clientSecret) {
    headers.Authorization = `Basic ${encodeBasicAuth(clientId, clientSecret)}`;
  }

  try {
    const res = await fetch(X_TOKEN_URL, {
      method: "POST",
      headers,
      body: body.toString(),
      signal: AbortSignal.timeout(X_HTTP_TIMEOUT_MS),
    });

    const payload = (await res.json().catch(() => ({}))) as XTokenApiResponse;
    if (!res.ok || !payload.access_token) {
      const detail =
        payload.error_description ||
        payload.error ||
        `X OAuth token hatası (HTTP ${res.status})`;
      return { ok: false, error: detail };
    }

    const expiresInSec =
      typeof payload.expires_in === "number" && payload.expires_in > 60
        ? payload.expires_in
        : 7200;
    const expiresAtIso = new Date(Date.now() + expiresInSec * 1000).toISOString();

    return {
      ok: true,
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token ?? null,
      expiresAtIso,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "X token sunucusuna bağlanılamadı.",
    };
  }
}

export async function fetchXAccountHandle(
  accessToken: string
): Promise<string | null> {
  try {
    const res = await fetch(X_USERS_ME_URL, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const payload = (await res.json().catch(() => ({}))) as {
      data?: { username?: string };
    };
    const username = payload.data?.username?.trim();
    return username ? `@${username.replace(/^@+/, "")}` : null;
  } catch {
    return null;
  }
}

export async function exchangeXAuthCodeAndSave(params: {
  supabase: SupabaseClient;
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<{ ok: true; accountHandle: string | null } | { ok: false; error: string }> {
  const { clientId, clientSecret } = await getXClientCredentials();
  if (!clientId) {
    return { ok: false, error: "X_CLIENT_ID ortam değişkeni tanımlı değil." };
  }

  const tokenResult = await requestXTokenEndpoint(
    {
      grant_type: "authorization_code",
      code: params.code,
      redirect_uri: params.redirectUri,
      client_id: clientId,
      code_verifier: params.codeVerifier,
    },
    clientId,
    clientSecret
  );

  if (!tokenResult.ok) {
    return tokenResult;
  }

  const accountHandle =
    (await fetchXAccountHandle(tokenResult.accessToken)) ?? "@SuperZekaClub";

  // Mevcut `auto_post_enabled` tercihini koru
  const { data: existing } = await params.supabase
    .from("integration_tokens")
    .select("auto_post_enabled")
    .eq("provider", X_PROVIDER_KEY)
    .maybeSingle();

  const existingAutoEnabled =
    existing && typeof (existing as Record<string, unknown>).auto_post_enabled === "boolean"
      ? Boolean((existing as Record<string, unknown>).auto_post_enabled)
      : true;

  const { error: upsertErr } = await params.supabase
    .from("integration_tokens")
    .upsert(
      {
        provider: X_PROVIDER_KEY,
        access_token: tokenResult.accessToken,
        refresh_token: tokenResult.refreshToken,
        expires_at: tokenResult.expiresAtIso,
        account_handle: accountHandle,
        auto_post_enabled: existingAutoEnabled,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "provider" }
    );

  if (upsertErr) {
    return {
      ok: false,
      error: `Token veritabanına kaydedilemedi: ${upsertErr.message}`,
    };
  }

  return { ok: true, accountHandle };
}

/**
 * X API isteği öncesinde geçerli `access_token` döndürür.
 * Token süresine 5 dakikadan az kaldıysa `refresh_token` ile otomatik yeniler
 * ve yeni `access_token` + `refresh_token` çiftini `integration_tokens` tablosunda günceller.
 */
export async function getValidXAccessToken(supabase: SupabaseClient): Promise<
  | {
      ok: true;
      accessToken: string;
      accountHandle: string | null;
      autoPostEnabled: boolean;
    }
  | { ok: false; error: string }
> {
  const { data, error } = await supabase
    .from("integration_tokens")
    .select("*")
    .eq("provider", X_PROVIDER_KEY)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: isMissingTokensTableError(error)
        ? "`integration_tokens` tablosu henüz oluşturulmamış."
        : `X token okunamadı: ${error.message}`,
    };
  }

  if (!data) {
    return {
      ok: false,
      error: "X hesabı bağlı değil. /admin üzerinden 'X Hesabını Bağla' ile yetkilendirin.",
    };
  }

  const row = data as unknown as XTokenRow;
  const expiresMs = Date.parse(row.expires_at);
  const needsRefresh =
    !Number.isFinite(expiresMs) || expiresMs - Date.now() < TOKEN_REFRESH_BUFFER_MS;

  if (!needsRefresh) {
    return {
      ok: true,
      accessToken: row.access_token,
      accountHandle: row.account_handle,
      autoPostEnabled: row.auto_post_enabled !== false,
    };
  }

  if (!row.refresh_token) {
    return {
      ok: false,
      error: "X access_token süresi doldu ve refresh_token yok. Lütfen hesabı yeniden bağlayın.",
    };
  }

  const { clientId, clientSecret } = await getXClientCredentials();
  if (!clientId) {
    return { ok: false, error: "X_CLIENT_ID ortam değişkeni tanımlı değil." };
  }

  const refreshed = await requestXTokenEndpoint(
    {
      grant_type: "refresh_token",
      refresh_token: row.refresh_token,
      client_id: clientId,
    },
    clientId,
    clientSecret
  );

  if (!refreshed.ok) {
    return {
      ok: false,
      error: `X token yenilenemedi: ${refreshed.error}`,
    };
  }

  const nextRefreshToken = refreshed.refreshToken ?? row.refresh_token;
  const { error: saveErr } = await supabase
    .from("integration_tokens")
    .update({
      access_token: refreshed.accessToken,
      refresh_token: nextRefreshToken,
      expires_at: refreshed.expiresAtIso,
      updated_at: new Date().toISOString(),
    })
    .eq("provider", X_PROVIDER_KEY);

  if (saveErr) {
    console.warn("[x-client] Yenilenen token kaydedilemedi:", saveErr.message);
  }

  return {
    ok: true,
    accessToken: refreshed.accessToken,
    accountHandle: row.account_handle,
    autoPostEnabled: row.auto_post_enabled !== false,
  };
}

/**
 * Türkiye takvim gününün (UTC+3) başlangıcını ISO olarak döndürür.
 */
function getStartOfTurkeyDayIso(): string {
  const TR_OFFSET_MS = 3 * 60 * 60 * 1000;
  const nowTr = new Date(Date.now() + TR_OFFSET_MS);
  const startTrUtcMs =
    Date.UTC(nowTr.getUTCFullYear(), nowTr.getUTCMonth(), nowTr.getUTCDate()) -
    TR_OFFSET_MS;
  return new Date(startTrUtcMs).toISOString();
}

export async function countXPostsToday(supabase: SupabaseClient): Promise<number> {
  const startIso = getStartOfTurkeyDayIso();
  const { count, error } = await supabase
    .from("articles")
    .select("id", { count: "exact", head: true })
    .gte("x_posted_at", startIso);

  if (error) {
    return 0;
  }
  return typeof count === "number" ? count : 0;
}

/**
 * `site_settings` içinde özel günlük X paylaşım kotası tanımlıysa (`daily_limit`) onu okur;
 * yoksa varsayılan `X_DAILY_AUTO_LIMIT` (8) değerini döner.
 */
export async function getXDailyAutoLimit(supabase: SupabaseClient): Promise<number> {
  try {
    const { data, error } = await supabase
      .from("site_settings")
      .select("key, value")
      .in("key", [...X_SETTINGS_KEYS]);

    if (!error && Array.isArray(data)) {
      for (const key of X_SETTINGS_KEYS) {
        const row = (data as Array<{ key?: string; value?: unknown }>).find(
          (r) => r.key === key
        );
        if (row && row.value && typeof row.value === "object") {
          const val = row.value as Record<string, unknown>;
          const rawLimit = Number(val.daily_limit ?? val.x_daily_limit);
          if (Number.isFinite(rawLimit) && rawLimit >= 1 && rawLimit <= 50) {
            return Math.floor(rawLimit);
          }
        }
      }
    }
  } catch {
    // site_settings okunamazsa varsayılan 8 ile devam et
  }
  return X_DAILY_AUTO_LIMIT;
}

export async function getXPostFormat(supabase: SupabaseClient): Promise<XPostFormat> {
  try {
    const { data, error } = await supabase
      .from("site_settings")
      .select("key, value")
      .in("key", [...X_SETTINGS_KEYS]);

    if (!error && Array.isArray(data)) {
      for (const key of X_SETTINGS_KEYS) {
        const row = (data as Array<{ key?: string; value?: unknown }>).find(
          (r) => r.key === key
        );
        if (row && row.value && typeof row.value === "object") {
          const val = row.value as Record<string, unknown>;
          const rawFormat = typeof val.x_post_format === "string" ? val.x_post_format.trim() : "";
          if (rawFormat === "single_card" || rawFormat === "single_image_clean_reply") {
            return rawFormat;
          }
        }
      }
    }
  } catch {
    // varsayılan formatla devam et
  }
  return DEFAULT_X_POST_FORMAT;
}

export async function getXAutomationStatus(
  supabase: SupabaseClient
): Promise<XAutomationStatus> {
  const { clientId } = await getXClientCredentials();
  const configured = Boolean(clientId);

  const [{ data, error }, postedToday, dailyLimit, postFormat] = await Promise.all([
    supabase
      .from("integration_tokens")
      .select("provider, expires_at, account_handle, auto_post_enabled, updated_at")
      .eq("provider", X_PROVIDER_KEY)
      .maybeSingle(),
    countXPostsToday(supabase),
    getXDailyAutoLimit(supabase),
    getXPostFormat(supabase),
  ]);

  if (error) {
    return {
      configured,
      connected: false,
      accountHandle: null,
      autoPostEnabled: false,
      postedToday,
      dailyLimit,
      postFormat,
      tokenExpiresAt: null,
      updatedAt: null,
      tableMissing: isMissingTokensTableError(error),
    };
  }

  if (!data) {
    return {
      configured,
      connected: false,
      accountHandle: null,
      autoPostEnabled: false,
      postedToday,
      dailyLimit,
      postFormat,
      tokenExpiresAt: null,
      updatedAt: null,
    };
  }

  const rec = data as Record<string, unknown>;
  return {
    configured,
    connected: true,
    accountHandle:
      typeof rec.account_handle === "string" && rec.account_handle.trim()
        ? rec.account_handle.trim()
        : "@SuperZekaClub",
    autoPostEnabled: rec.auto_post_enabled !== false,
    postedToday,
    dailyLimit,
    postFormat,
    tokenExpiresAt: typeof rec.expires_at === "string" ? rec.expires_at : null,
    updatedAt: typeof rec.updated_at === "string" ? rec.updated_at : null,
  };
}

export async function setXAutoPostEnabled(
  supabase: SupabaseClient,
  enabled: boolean
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase
    .from("integration_tokens")
    .update({
      auto_post_enabled: enabled,
      updated_at: new Date().toISOString(),
    })
    .eq("provider", X_PROVIDER_KEY)
    .select("provider")
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }
  if (!data) {
    return { ok: false, error: "Önce X hesabını bağlamanız gerekiyor." };
  }
  return { ok: true };
}

export async function updateXAutomationSettings(
  supabase: SupabaseClient,
  patch: {
    xPostFormat?: XPostFormat;
    dailyLimit?: number;
  }
): Promise<{ ok: boolean; error?: string }> {
  const { data: existingRow } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", "x_automation")
    .maybeSingle();

  const currentVal =
    existingRow &&
    typeof existingRow === "object" &&
    "value" in existingRow &&
    existingRow.value &&
    typeof existingRow.value === "object" &&
    !Array.isArray(existingRow.value)
      ? ({ ...(existingRow.value as Record<string, unknown>) } as Record<string, unknown>)
      : {};

  if (patch.xPostFormat) {
    currentVal.x_post_format = patch.xPostFormat;
  }
  if (typeof patch.dailyLimit === "number" && Number.isFinite(patch.dailyLimit)) {
    const clamped = Math.max(1, Math.min(20, Math.floor(patch.dailyLimit)));
    currentVal.daily_limit = clamped;
  }

  const { error } = await supabase.from("site_settings").upsert(
    {
      key: "x_automation",
      value: currentVal,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

function stripUrlsAndNoise(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\bsuperzeka\.club\S*/gi, "")
    .replace(/#[\p{L}\p{N}_]+/gu, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\uFE0F/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function truncateTweet(text: string, maxLen = 220): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 120 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`;
}

export function buildLinkFreeHookAndReply(article: Record<string, unknown>): {
  mainTweet: string;
  replyTweet: string;
  articleUrl: string;
} {
  const slug = typeof article.slug === "string" ? article.slug.trim() : "";
  const section = article.section === "atolye" ? "atolye" : "nabiz";
  const articleUrl = slug
    ? `${getSiteUrl()}/${section}/${slug}`
    : getSiteUrl();

  const title = typeof article.title === "string" ? article.title.trim() : "";
  const oneLiner =
    typeof article.one_liner === "string" ? article.one_liner.trim() : "";
  const xSummary =
    typeof article.x_summary === "string" ? article.x_summary.trim() : "";

  const dist =
    article.distribution &&
    typeof article.distribution === "object" &&
    !Array.isArray(article.distribution)
      ? (article.distribution as Record<string, unknown>)
      : article.agent_meta &&
          typeof article.agent_meta === "object" &&
          !Array.isArray(article.agent_meta) &&
          typeof (article.agent_meta as Record<string, unknown>).distribution === "object"
        ? ((article.agent_meta as Record<string, unknown>)
            .distribution as Record<string, unknown>)
        : null;

  const hookFirst =
    dist && typeof dist.x_hook === "string" && dist.x_hook.trim()
      ? dist.x_hook.trim()
      : dist && Array.isArray(dist.x_thread) && typeof dist.x_thread[0] === "string"
        ? dist.x_thread[0].trim()
        : "";

  // Ana tweet: maksimum 220 karakter, sıfır emoji, sıfır hashtag, sıfır link
  const rawHook =
    stripUrlsAndNoise(hookFirst) ||
    stripUrlsAndNoise(xSummary) ||
    stripUrlsAndNoise(oneLiner) ||
    stripUrlsAndNoise(title) ||
    "Yapay zeka gündeminden yeni dosya yayında.";

  const mainTweet = truncateTweet(rawHook, 220);
  const replyTweet = `Sade Anlatım ve Derin Analiz'in tamamı:\n${articleUrl}`;

  return { mainTweet, replyTweet, articleUrl };
}

/**
 * Makalenin 16:9 kapak görselini X API v2 (`POST https://api.x.com/2/media/upload`) ile yükler.
 * Hata durumunda null döner (metinle devam edilir, akış bozulmaz).
 */
async function uploadCoverImageToX(
  accessToken: string,
  coverImagePath: string | null | undefined
): Promise<string | null> {
  const raw = (coverImagePath ?? "").trim();
  if (!raw) return null;

  const imageUrl = toAbsoluteUrl(raw);

  try {
    const imgRes = await fetch(imageUrl, {
      method: "GET",
      signal: AbortSignal.timeout(20_000),
    });
    if (!imgRes.ok) {
      console.warn(`[x-client] Kapak görseli indirilemedi (${imgRes.status}): ${imageUrl}`);
      return null;
    }

    const contentType =
      imgRes.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ||
      "image/jpeg";

    if (
      contentType !== "image/jpeg" &&
      contentType !== "image/png" &&
      contentType !== "image/webp" &&
      contentType !== "image/gif"
    ) {
      console.warn(`[x-client] Desteklenmeyen görsel MIME tipi: ${contentType}`);
      return null;
    }

    const arrayBuf = await imgRes.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_MEDIA_BYTES) {
      console.warn(
        `[x-client] Kapak görseli boyutu sınır dışı (${arrayBuf.byteLength} bayt).`
      );
      return null;
    }

    const ext =
      contentType === "image/png"
        ? "png"
        : contentType === "image/webp"
          ? "webp"
          : "jpg";
    const form = new FormData();
    form.append("media", new Blob([arrayBuf], { type: contentType }), `cover.${ext}`);
    form.append("media_category", "tweet_image");
    form.append("media_type", contentType);

    const uploadRes = await fetch(X_MEDIA_UPLOAD_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
      signal: AbortSignal.timeout(X_HTTP_TIMEOUT_MS),
    });

    const payload = (await uploadRes.json().catch(() => ({}))) as {
      data?: { id?: string };
      media_id_string?: string;
      id?: string;
      detail?: string;
      title?: string;
    };

    if (!uploadRes.ok) {
      console.warn(
        `[x-client] X v2 media upload başarısız (HTTP ${uploadRes.status}):`,
        payload.detail || payload.title || "Bilinmeyen hata"
      );
      return null;
    }

    const mediaId =
      payload.data?.id || payload.media_id_string || payload.id || null;
    return mediaId ? String(mediaId) : null;
  } catch (err) {
    console.warn("[x-client] X v2 media upload istisnası (metinle devam ediliyor):", err);
    return null;
  }
}

async function createXTweet(
  accessToken: string,
  body: Record<string, unknown>
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const res = await fetch(X_TWEETS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(X_HTTP_TIMEOUT_MS),
    });

    const payload = (await res.json().catch(() => ({}))) as {
      data?: { id?: string };
      detail?: string;
      title?: string;
      errors?: Array<{ message?: string }>;
    };

    if (!res.ok || !payload.data?.id) {
      const msg =
        payload.detail ||
        payload.errors?.[0]?.message ||
        payload.title ||
        `X Tweet API hatası (HTTP ${res.status})`;
      return { ok: false, error: msg };
    }

    return { ok: true, id: String(payload.data.id) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "X Tweet API bağlantı hatası",
    };
  }
}

/**
 * Bir makaleyi link-cezasız formatta X'te yayınlar:
 * 1) 16:9 kapak görseli -> POST /2/media/upload (başarısızsa metinle devam)
 * 2) Ana tweet -> Ece'nin link içermeyen kanca metni + media_id
 * 3) Yanıt tweeti -> Makalenin tam URL'si + "Sade Anlatım ve Derin Analiz" çağrısı
 */
export async function publishArticleToX(
  supabase: SupabaseClient,
  articleId: string,
  options: { mode: "auto" | "manual" }
): Promise<PublishToXResult> {
  const { data: articleRow, error: artErr } = await supabase
    .from("articles")
    .select("*")
    .eq("id", articleId)
    .maybeSingle();

  if (artErr || !articleRow) {
    return {
      ok: false,
      error: artErr?.message ?? "Paylaşılacak makale bulunamadı.",
    };
  }

  const rec = articleRow as Record<string, unknown>;

  if (rec.status !== "published") {
    return {
      ok: false,
      skipped: true,
      reason: "Taslak makaleler X'te paylaşılmaz (önce yayınlayın).",
    };
  }

  if (rec.x_posted_at || rec.x_tweet_id) {
    return {
      ok: false,
      skipped: true,
      reason: "Bu makale zaten X'te paylaşılmış (mükerrer paylaşım engellendi).",
      tweetId: typeof rec.x_tweet_id === "string" ? rec.x_tweet_id : undefined,
    };
  }

  const tokenState = await getValidXAccessToken(supabase);
  if (!tokenState.ok) {
    return {
      ok: false,
      skipped: options.mode === "auto",
      error: tokenState.error,
      reason: tokenState.error,
    };
  }

  if (options.mode === "auto") {
    if (!tokenState.autoPostEnabled) {
      return {
        ok: false,
        skipped: true,
        reason: "X otomatik paylaşım admin panelinden kapalı.",
      };
    }

    const [postedToday, dailyLimit] = await Promise.all([
      countXPostsToday(supabase),
      getXDailyAutoLimit(supabase),
    ]);
    if (postedToday >= dailyLimit) {
      return {
        ok: false,
        skipped: true,
        reason: `Günlük otomatik X paylaşım limitine (${dailyLimit}/${dailyLimit}) ulaşıldı.`,
      };
    }
  }

  const { mainTweet, articleUrl } = buildLinkFreeHookAndReply(rec);
  const postFormat = await getXPostFormat(supabase);
  const coverPath =
    (typeof rec.cover_image === "string" && rec.cover_image.trim()) ||
    (typeof rec.cover_image_url === "string" && rec.cover_image_url.trim()) ||
    null;

  // Format A: `single_card` — Tek tweet, tıklanabilir tek büyük OG kartı (çift görsel yok, yanıt yok)
  if (postFormat === "single_card") {
    const cardText = `${truncateTweet(mainTweet, 220)}\n\n${articleUrl}`;
    const cardOutcome = await createXTweet(tokenState.accessToken, { text: cardText });
    if (!cardOutcome.ok) {
      return {
        ok: false,
        error: `Tek kart tweeti paylaşılamadı: ${cardOutcome.error}`,
      };
    }

    await safeAdminUpdate(supabase, "articles", articleId, {
      x_posted_at: new Date().toISOString(),
      x_tweet_id: cardOutcome.id,
    });

    const handleSlug = (tokenState.accountHandle ?? "SuperZekaClub").replace(/^@+/, "");
    return {
      ok: true,
      tweetId: cardOutcome.id,
      replyTweetId: null,
      tweetUrl: `https://x.com/${handleSlug}/status/${cardOutcome.id}`,
      mediaUploaded: false,
      accountHandle: tokenState.accountHandle,
    };
  }

  // Format B (Varsayılan): `single_image_clean_reply`
  // Ana tweette tek 16:9 görsel + veri dolu kanca; yanıt tweetinde büyük görseli ikinci kez
  // tekrarlamayan kompakt kart (`?card=compact` -> twitter:card=summary) ile temiz bağlantı.
  const mediaId = await uploadCoverImageToX(tokenState.accessToken, coverPath);

  const mainBody: Record<string, unknown> = {
    text: mainTweet,
    ...(mediaId ? { media: { media_ids: [mediaId] } } : {}),
  };

  const mainOutcome = await createXTweet(tokenState.accessToken, mainBody);
  if (!mainOutcome.ok) {
    return {
      ok: false,
      error: `Ana tweet paylaşılamadı: ${mainOutcome.error}`,
    };
  }

  const compactUrl = articleUrl.includes("?")
    ? `${articleUrl}&card=compact`
    : `${articleUrl}?card=compact`;
  const cleanReplyTweet = `Sade Anlatım ve Derin Analiz'in tamamı:\n${compactUrl}`;

  let replyTweetId: string | null = null;
  const replyOutcome = await createXTweet(tokenState.accessToken, {
    text: cleanReplyTweet,
    reply: {
      in_reply_to_tweet_id: mainOutcome.id,
    },
  });

  if (replyOutcome.ok) {
    replyTweetId = replyOutcome.id;
  } else {
    console.warn(
      `[x-client] Yanıt tweeti paylaşılamadı (ana tweet ${mainOutcome.id} yayında):`,
      replyOutcome.error
    );
  }

  await safeAdminUpdate(supabase, "articles", articleId, {
    x_posted_at: new Date().toISOString(),
    x_tweet_id: mainOutcome.id,
    ...(replyTweetId ? { x_reply_tweet_id: replyTweetId } : {}),
  });

  const handleSlug = (tokenState.accountHandle ?? "SuperZekaClub").replace(
    /^@+/,
    ""
  );

  return {
    ok: true,
    tweetId: mainOutcome.id,
    replyTweetId,
    tweetUrl: `https://x.com/${handleSlug}/status/${mainOutcome.id}`,
    mediaUploaded: Boolean(mediaId),
    accountHandle: tokenState.accountHandle,
  };
}
