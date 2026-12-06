import { NextResponse, type NextRequest } from "next/server";
import { authClient } from "@/lib/supabase/auth";
import { isAdminEmail } from "@/lib/config";

// The "Sign in" button in the dashboard email lands here.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const tokenHash = url.searchParams.get("token_hash");
  const code = url.searchParams.get("code");
  const supabase = await authClient();
  let email: string | undefined;
  if (tokenHash && /^[\w-]{10,200}$/.test(tokenHash)) {
    const { data } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
    email = data.user?.email;
  } else if (code) {
    const { data } = await supabase.auth.exchangeCodeForSession(code);
    email = data.user?.email;
  }
  if (!email) return NextResponse.redirect(new URL("/admin/login?link=expired", url.origin));
  if (!isAdminEmail(email)) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/admin/login?link=denied", url.origin));
  }
  return NextResponse.redirect(new URL("/admin", url.origin));
}
