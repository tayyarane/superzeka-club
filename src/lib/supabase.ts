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

/**
 * Bracket notation ile çalışma zamanı (Cloudflare Workers runtime) env değişkenlerini okur;
 * Next.js build-time `NEXT_PUBLIC_*` statik değiştirmesinin `undefined` gömmesini engeller.
 */
function readRuntimeEnv(key: string): string | undefined {
  const env = process.env as Record<string, string | undefined>;
  const val = env[key];
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined;
}

let cachedKey = "";
let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  const url =
    readRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL") ?? readRuntimeEnv("SUPABASE_URL");
  const anonKey =
    readRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") ??
    readRuntimeEnv("SUPABASE_ANON_KEY");
  return Boolean(hasValidUrl(url) && anonKey && anonKey.length > 10);
}

/**
 * Güvenli Supabase istemcisi döndürür.
 * NOT: Cloudflare Workers `fetch()` üzerinde `cache: "no-store"` desteklenmediği için
 * özel `cache` seçeneği eklenmez; önbelleksizlik Next.js `force-dynamic` ile sağlanır.
 */
export function getSupabaseClient(): SupabaseClient | null {
  const url =
    readRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL") ?? readRuntimeEnv("SUPABASE_URL");
  const anonKey =
    readRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") ??
    readRuntimeEnv("SUPABASE_ANON_KEY");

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
    });
    cachedKey = key;
  }

  return cachedClient;
}

export const supabase: SupabaseClient | null = getSupabaseClient();
