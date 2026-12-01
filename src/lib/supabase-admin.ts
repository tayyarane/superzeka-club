import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getEnv, getFirstEnv } from "@/lib/env";

function hasValidUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function isSupabaseAdminConfigured(): Promise<boolean> {
  const [url, serviceKey] = await Promise.all([
    getFirstEnv("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"),
    getEnv("SUPABASE_SERVICE_ROLE_KEY"),
  ]);
  return Boolean(hasValidUrl(url) && serviceKey && serviceKey.length > 10);
}

/**
 * Yalnızca sunucu tarafında (API route / Server Component) kullanılan,
 * `SUPABASE_SERVICE_ROLE_KEY` ile RLS politikalarını aşan admin Supabase istemcisi.
 * Env değerlerini modül seviyesinde değil, her istekte çalışma zamanında
 * Cloudflare `ctx.env` + `process.env` üzerinden okur.
 */
export async function getSupabaseAdminClient(): Promise<SupabaseClient | null> {
  const [url, serviceKey] = await Promise.all([
    getFirstEnv("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"),
    getEnv("SUPABASE_SERVICE_ROLE_KEY"),
  ]);

  if (!hasValidUrl(url) || !serviceKey || serviceKey.length <= 10) {
    return null;
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
