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
let cachedAdminClient: SupabaseClient | null = null;

export function isSupabaseAdminConfigured(): boolean {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL
  )?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(hasValidUrl(url) && serviceKey && serviceKey.length > 10);
}

/**
 * Yalnızca sunucu tarafında (API route / Server Component) kullanılan,
 * `SUPABASE_SERVICE_ROLE_KEY` ile RLS politikalarını aşan admin Supabase istemcisi.
 * Env değişkenleri yoksa build veya runtime'da hata fırlatmaz, `null` döner.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL
  )?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!hasValidUrl(url) || !serviceKey || serviceKey.length <= 10) {
    return null;
  }

  const key = `${url}::${serviceKey}`;
  if (!cachedAdminClient || cachedKey !== key) {
    cachedAdminClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    cachedKey = key;
  }

  return cachedAdminClient;
}
