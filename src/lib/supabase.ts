import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function hasValidUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

let cachedKey = "";
let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return Boolean(hasValidUrl(url) && anonKey && anonKey.length > 10);
}

/**
 * Güvenli Supabase istemcisi döndürür.
 * Lokal veya CI/build ortamında env değişkenleri tanımlı değilse hata fırlatmaz, `null` döner.
 * Cloudflare Workers runtime env değişkenlerini her çağrıda güvenle okur.
 */
export function getSupabaseClient(): SupabaseClient | null {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL
  )?.trim();
  const anonKey = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY
  )?.trim();

  if (!hasValidUrl(url) || !anonKey || anonKey.length <= 10) {
    return null;
  }

  const key = `${url}::${anonKey}`;
  if (!cachedClient || cachedKey !== key) {
    cachedClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
      },
    });
    cachedKey = key;
  }

  return cachedClient;
}

export const supabase: SupabaseClient | null = getSupabaseClient();
