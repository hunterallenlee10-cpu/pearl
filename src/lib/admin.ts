import "server-only";
import { redirect } from "next/navigation";
import { authClient } from "./supabase/auth";
import { isAdminEmail, supabaseConfig } from "./config";

// Who may use the dashboard: a signed-in Supabase user whose email is in ADMIN_EMAILS. Checked on
// every dashboard page and every dashboard action (the service role is only used after this).

export type Admin = { email: string };

export async function currentAdmin(): Promise<Admin | null> {
  const cfg = supabaseConfig();
  if (!cfg.ready || !cfg.authReady) return null;
  const supabase = await authClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  return email && isAdminEmail(email) ? { email } : null;
}

/** For pages: sends anyone else to the sign-in page. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

/** For server actions and route handlers: throws instead of redirecting. */
export async function assertAdmin(): Promise<Admin> {
  const admin = await currentAdmin();
  if (!admin) throw new Error("Not signed in");
  return admin;
}
