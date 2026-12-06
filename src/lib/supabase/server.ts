import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/lib/config";

let admin: SupabaseClient | null = null;

/**
 * Service-role client. Server only: it bypasses row level security, so every caller must do its
 * own checks (public actions validate input; dashboard actions call requireAdmin first).
 */
export function db(): SupabaseClient {
  const { url, serviceKey, ready } = supabaseConfig();
  if (!ready) throw new Error("Supabase is not configured");
  admin ??= createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
  return admin;
}

export function dbReady(): boolean {
  return supabaseConfig().ready;
}

/** Public URL of an uploaded product photo. */
export function photoUrl(path: string): string {
  return `${supabaseConfig().url}/storage/v1/object/public/product-photos/${path}`;
}
