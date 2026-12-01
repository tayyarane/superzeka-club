import type { SupabaseClient } from "@supabase/supabase-js";

type DbPayload = Record<string, unknown>;

function extractMissingColumn(error: { code?: string; message?: string }): string | null {
  const msg = error.message ?? "";
  // PostgREST PGRST204: "Could not find the 'xyz' column of 'articles' in the schema cache"
  const pgrstMatch = msg.match(/Could not find the '([^']+)' column/i);
  if (pgrstMatch?.[1]) return pgrstMatch[1];

  // Postgres 42703: column "xyz" of relation "articles" does not exist
  const pgMatch = msg.match(/column "([^"]+)" of relation/i);
  if (pgMatch?.[1]) return pgMatch[1];

  return null;
}

/**
 * Veritabanında tanımlı olmayan opsiyonel sütunları otomatik ayıklayarak güvenli INSERT yapar.
 */
export async function safeAdminInsert(
  supabase: SupabaseClient,
  table: string,
  initialPayload: DbPayload
) {
  const payload: DbPayload = { ...initialPayload };

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const result = await supabase.from(table).insert(payload).select("*").single();
    if (!result.error) return result;

    const missingCol = extractMissingColumn(result.error);
    if (missingCol && missingCol in payload) {
      delete payload[missingCol];
      continue;
    }

    return result;
  }

  return supabase.from(table).insert(payload).select("*").single();
}

/**
 * Veritabanında tanımlı olmayan opsiyonel sütunları otomatik ayıklayarak güvenli UPDATE yapar.
 */
export async function safeAdminUpdate(
  supabase: SupabaseClient,
  table: string,
  id: string,
  initialPayload: DbPayload
) {
  const payload: DbPayload = { ...initialPayload };

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const result = await supabase
      .from(table)
      .update(payload)
      .eq("id", id)
      .select("*")
      .single();
    if (!result.error) return result;

    const missingCol = extractMissingColumn(result.error);
    if (missingCol && missingCol in payload) {
      delete payload[missingCol];
      continue;
    }

    return result;
  }

  return supabase.from(table).update(payload).eq("id", id).select("*").single();
}
