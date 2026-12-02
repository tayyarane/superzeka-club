import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

interface SubscriberItem {
  id: string;
  email: string;
  audience_pref?: string | null;
  source?: string | null;
  created_at: string;
}

export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const supabase = await getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY veya NEXT_PUBLIC_SUPABASE_URL tanımlı değil.",
        subscribers: [],
        total: 0,
      },
      { status: 503 }
    );
  }

  try {
    const [newsletterRes, legacyRes] = await Promise.all([
      supabase
        .from("newsletter_subscribers")
        .select("id, email, source, created_at")
        .order("created_at", { ascending: false })
        .limit(1000),
      supabase
        .from("subscribers")
        .select("id, email, audience_pref, created_at")
        .order("created_at", { ascending: false })
        .limit(1000),
    ]);

    const byEmail = new Map<string, SubscriberItem>();

    if (!newsletterRes.error && Array.isArray(newsletterRes.data)) {
      for (const row of newsletterRes.data) {
        const email = String(row.email ?? "").trim().toLowerCase();
        if (!email) continue;
        byEmail.set(email, {
          id: String(row.id),
          email,
          source: typeof row.source === "string" ? row.source : "site",
          audience_pref:
            typeof row.source === "string"
              ? `Haftalık Z Raporu (${row.source})`
              : "Haftalık Z Raporu",
          created_at: String(row.created_at ?? new Date().toISOString()),
        });
      }
    }

    if (!legacyRes.error && Array.isArray(legacyRes.data)) {
      for (const row of legacyRes.data) {
        const email = String(row.email ?? "").trim().toLowerCase();
        if (!email || byEmail.has(email)) continue;
        byEmail.set(email, {
          id: String(row.id),
          email,
          audience_pref:
            typeof row.audience_pref === "string" ? row.audience_pref : "Herkes İçin",
          source: "legacy",
          created_at: String(row.created_at ?? new Date().toISOString()),
        });
      }
    }

    if (newsletterRes.error && legacyRes.error) {
      console.error("[/api/admin/subscribers GET] Supabase hatası:", {
        newsletter: newsletterRes.error.message,
        legacy: legacyRes.error.message,
      });
      return NextResponse.json(
        { error: newsletterRes.error.message || "Abone listesi yüklenemedi." },
        { status: 500 }
      );
    }

    const subscribers = Array.from(byEmail.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    return NextResponse.json({
      subscribers,
      total: subscribers.length,
    });
  } catch (err) {
    console.error("[/api/admin/subscribers GET] Beklenmeyen hata:", err);
    return NextResponse.json(
      { error: "Abone listesi alınırken beklenmeyen hata oluştu." },
      { status: 500 }
    );
  }
}
