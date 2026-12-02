import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Her istekte çalışma zamanında (request-time) önce Cloudflare Workers
 * `getCloudflareContext({ async: true }).env` bağlamından, yoksa `process.env`
 * üzerinden ortam değişkenini okur.
 * Modül seviyesinde build-time önbellekleme yapmaz; lokal `next dev` / `next build`
 * ortamlarında Cloudflare context yoksa güvenle `process.env` fallback'ine düşer.
 */
export async function getEnv(key: string): Promise<string | undefined> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const cfEnv = ctx?.env as unknown as Record<string, unknown> | undefined;
    const cfVal = cfEnv?.[key];
    if (typeof cfVal === "string" && cfVal.trim().length > 0) {
      return cfVal.trim();
    }
  } catch {
    // Lokal dev / build ortamında Cloudflare Worker context'i bulunmaz; process.env'ye geç
  }

  const procEnv = process.env as Record<string, string | undefined>;
  const procVal = procEnv[key];
  if (typeof procVal === "string" && procVal.trim().length > 0) {
    return procVal.trim();
  }

  return undefined;
}

/**
 * Verilen anahtarlardan ilk dolu olanı runtime'da döndürür.
 */
export async function getFirstEnv(...keys: string[]): Promise<string | undefined> {
  for (const key of keys) {
    const val = await getEnv(key);
    if (val) return val;
  }
  return undefined;
}

export interface CloudflareAiBinding {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

/**
 * Cloudflare Workers runtime'ında `AI` binding'ini (wrangler.jsonc -> "ai": { "binding": "AI" })
 * döndürür. Lokal dev veya non-Workers ortamda null döner.
 */
export async function getCloudflareAiBinding(): Promise<CloudflareAiBinding | null> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const cfEnv = ctx?.env as unknown as Record<string, unknown> | undefined;
    const ai = cfEnv?.AI;
    if (
      ai &&
      typeof ai === "object" &&
      typeof (ai as CloudflareAiBinding).run === "function"
    ) {
      return ai as CloudflareAiBinding;
    }
  } catch {
    // Lokal dev / build ortamında Cloudflare Worker context'i bulunmaz
  }
  return null;
}
