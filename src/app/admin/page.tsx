import type { Metadata } from "next";
import { AdminDashboard } from "@/components/AdminDashboard";
import { getAdminPassword, isAdminAuthenticated } from "@/lib/admin-auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Yönetim Masası",
  robots: {
    index: false,
    follow: false,
  },
};

function hasRuntimeEnv(key: string): boolean {
  const env = process.env as Record<string, string | undefined>;
  return Boolean(env[key]?.trim());
}

export default async function AdminPage() {
  const authenticated = await isAdminAuthenticated();

  return (
    <AdminDashboard
      initialAuthenticated={authenticated}
      adminConfigured={Boolean(getAdminPassword())}
      supabaseAdminConfigured={isSupabaseAdminConfigured()}
      geminiConfigured={hasRuntimeEnv("GEMINI_API_KEY")}
      openrouterConfigured={hasRuntimeEnv("OPENROUTER_API_KEY")}
    />
  );
}
