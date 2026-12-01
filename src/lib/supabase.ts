import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getFirstEnv } from "@/lib/env";

function hasValidUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function isSupabaseConfigured(): Promise<boolean> {
  const [url, anonKey] = await Promise.all([
    getFirstEnv("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"),
    getFirstEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_ANON_KEY"),
  ]);
  return Boolean(hasValidUrl(url) && anonKey && anonKey.length > 10);
}

/**
 * Güvenli Supabase (anon) istemcisi döndürür.
 * Her istekte çalışma zamanında `getCloudflareContext().env` + `process.env` üzerinden okur.
 */
export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  const [url, anonKey] = await Promise.all([
    getFirstEnv("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"),
    getFirstEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_ANON_KEY"),
  ]);

  if (!hasValidUrl(url) || !anonKey || anonKey.length <= 10) {
    return null;
  }

  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
