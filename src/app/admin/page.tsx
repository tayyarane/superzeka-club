import type { Metadata } from "next";
import { AdminDashboard } from "@/components/AdminDashboard";
import { getAdminPassword, isAdminAuthenticated } from "@/lib/admin-auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase-admin";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Yönetim Masası",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminPage() {
  const [
    authenticated,
    adminPwd,
    supabaseAdminConfigured,
    geminiKey,
    openrouterKey,
    deepseekKey,
  ] = await Promise.all([
    isAdminAuthenticated(),
    getAdminPassword(),
    isSupabaseAdminConfigured(),
    getEnv("GEMINI_API_KEY"),
    getEnv("OPENROUTER_API_KEY"),
    getEnv("DEEPSEEK_API_KEY"),
  ]);

  return (
    <AdminDashboard
      initialAuthenticated={authenticated}
      adminConfigured={Boolean(adminPwd)}
      supabaseAdminConfigured={supabaseAdminConfigured}
      geminiConfigured={Boolean(geminiKey)}
      openrouterConfigured={Boolean(openrouterKey)}
      deepseekConfigured={Boolean(deepseekKey)}
    />
  );
}
