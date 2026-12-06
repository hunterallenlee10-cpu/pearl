"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authClient } from "@/lib/supabase/auth";
import { isAdminEmail, supabaseConfig } from "@/lib/config";
import { rateLimited } from "@/lib/rate-limit";

export type LoginState = { step: "email" | "code"; email?: string; message?: string; error?: string };

const Email = z.string().trim().toLowerCase().email().max(200);
const Code = z
  .string()
  .trim()
  .regex(/^\d{6}$/);

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function requestCode(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (!supabaseConfig().authReady) return { step: "email", error: "Sign-in isn't connected yet." };
  const parsed = Email.safeParse(form.get("email"));
  if (!parsed.success) return { step: "email", error: "Please enter your email address." };
  if (await rateLimited("admin-login", 6))
    return { step: "email", error: "Too many tries. Please wait a few minutes." };
  const email = parsed.data;
  // Only allowed addresses get an email; everyone sees the same answer.
  if (isAdminEmail(email)) {
    const supabase = await authClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, emailRedirectTo: `${await origin()}/admin/auth/confirm` },
    });
    if (error) console.error("admin sign-in email failed", error.status, error.code);
  }
  return {
    step: "code",
    email,
    message: "If that address can use the dashboard, a 6-digit code is on its way. It works for one hour.",
  };
}

export async function verifyCode(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = Email.safeParse(form.get("email"));
  const code = Code.safeParse(String(form.get("code") ?? "").replace(/\s/g, ""));
  if (!email.success) return { step: "email", error: "Please enter your email address again." };
  if (!code.success) return { step: "code", email: email.data, error: "The code is 6 numbers." };
  if (await rateLimited("admin-verify", 10))
    return { step: "code", email: email.data, error: "Too many tries. Please wait a few minutes." };
  const supabase = await authClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.data,
    token: code.data,
    type: "email",
  });
  if (error || !data.user)
    return {
      step: "code",
      email: email.data,
      error: "That code didn't work. Check it, or ask for a new one.",
    };
  if (!isAdminEmail(data.user.email)) {
    await supabase.auth.signOut();
    return { step: "email", error: "That address can't use the dashboard." };
  }
  redirect("/admin");
}

export async function signOut() {
  const supabase = await authClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}
