// Which outside services are connected. Read on the server only (keys never reach the browser).

export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return { url, anonKey, serviceKey, ready: Boolean(url && serviceKey), authReady: Boolean(url && anonKey) };
}

/**
 * Stripe is "ready" only with a test-mode key, unless the owner has approved going live
 * (STRIPE_LIVE_APPROVED=yes, set by Hunter at launch). A live key on its own is ignored.
 */
export function stripeConfig() {
  const key = process.env.STRIPE_SECRET_KEY || "";
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";
  const isTest = key.startsWith("sk_test_") || key.startsWith("rk_test_");
  const isLive = key.startsWith("sk_live_") || key.startsWith("rk_live_");
  const liveApproved = process.env.STRIPE_LIVE_APPROVED === "yes";
  const ready = Boolean(key) && (isTest || (isLive && liveApproved));
  return {
    key,
    webhookSecret,
    ready,
    mode: ready ? (isLive ? ("live" as const) : ("test" as const)) : ("off" as const),
    blockedLiveKey: isLive && !liveApproved,
    // only for local tests against a fake Stripe server
    apiBase: process.env.STRIPE_API_BASE || "",
  };
}

export function resendConfig() {
  const key = process.env.RESEND_API_KEY || "";
  return {
    key,
    from: process.env.RESEND_FROM || "Pearl Bakery <onboarding@resend.dev>",
    ready: Boolean(key),
  };
}

export function twilioConfig() {
  const sid = process.env.TWILIO_ACCOUNT_SID || "";
  const token = process.env.TWILIO_AUTH_TOKEN || "";
  const from = process.env.TWILIO_FROM || "";
  return {
    sid,
    token,
    from,
    ready: Boolean(sid && token && from),
    apiBase: process.env.TWILIO_API_BASE || "",
  };
}

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || "pearlbakerymd@gmail.com")
    .split(/[,\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  return !!email && adminEmails().includes(email.trim().toLowerCase());
}
