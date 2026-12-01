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

export default async function AdminPage() {
  const authenticated = await isAdminAuthenticated();

  return (
    <AdminDashboard
      initialAuthenticated={authenticated}
      adminConfigured={Boolean(getAdminPassword())}
      supabaseAdminConfigured={isSupabaseAdminConfigured()}
      geminiConfigured={Boolean(process.env.GEMINI_API_KEY?.trim())}
    />
  );
}
