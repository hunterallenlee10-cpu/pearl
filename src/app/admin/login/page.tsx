import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/LoginForm";
import { currentAdmin } from "@/lib/admin";
import { supabaseConfig } from "@/lib/config";
import { WheatSprig } from "@/components/ui/Doodle";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

const NOTICES: Record<string, string> = {
  expired: "That sign-in link has expired or was already used. Ask for a new code below.",
  denied: "That address can't use the dashboard.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  if (await currentAdmin()) redirect("/admin");
  const { link } = await searchParams;
  const cfg = supabaseConfig();
  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-16">
      <div className="admin-card w-full max-w-md p-7 sm:p-9">
        <WheatSprig className="text-wheat-ink mb-3 h-10 w-10" aria-hidden />
        <p className="eyebrow text-wheat-ink">Pearl Bakery</p>
        <h1 className="font-display text-crust mt-1 text-4xl">Dashboard</h1>
        {cfg.ready && cfg.authReady ? (
          <>
            <p className="text-crust-soft mt-2 mb-6">
              Sign in with a code sent to your email. No password to remember.
            </p>
            <LoginForm notice={link ? NOTICES[link] : undefined} />
          </>
        ) : (
          <div className="bg-parchment mt-5 rounded-xl p-4">
            <p className="font-semibold">The dashboard isn&apos;t connected yet.</p>
            <p className="mt-1">
              It needs the order database. Hunter adds the Supabase keys in Vercel (see
              SWITCH-FROM-OVENBELL.md), and then this page asks for your email.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
