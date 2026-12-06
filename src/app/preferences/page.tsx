import type { Metadata } from "next";
import Link from "next/link";
import { PreferencesForm } from "@/components/shop/PreferencesForm";
import { prefsByToken } from "@/lib/preferences";
import { dbReady } from "@/lib/supabase/server";
import { business } from "@/content/business";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Email and text preferences",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PreferencesPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; unsubscribed?: string }>;
}) {
  const { token, unsubscribed } = await searchParams;
  const prefs = dbReady() ? await prefsByToken(token).catch(() => null) : null;
  return (
    <section className="bg-parchment min-h-[60vh] pt-28 pb-20 md:pt-36 md:pb-28">
      <div className="container-page max-w-2xl">
        <p className="eyebrow text-wheat-ink">Your preferences</p>
        <h1 className="display-md mt-3">
          Emails and <em className="italic">texts.</em>
        </h1>
        {prefs ? (
          <>
            {unsubscribed && (
              <p role="status" className="bg-flour mt-6 rounded-xl p-4 font-semibold">
                You&rsquo;re unsubscribed. Sorry to see you go, and you&rsquo;re always welcome at the
                farmstand.
              </p>
            )}
            <p className="mt-5 text-lg">
              Choose what you&rsquo;d like to hear about. You can change this any time.
            </p>
            <div className="mt-8">
              <PreferencesForm
                token={token!}
                email={prefs.email}
                phone={prefs.phone}
                emailOptIn={prefs.emailOptIn}
                smsOptIn={prefs.smsOptIn}
              />
            </div>
          </>
        ) : (
          <p className="mt-5 text-lg">
            Use the link at the bottom of any email from Pearl Bakery to change your preferences, or{" "}
            <a href={`mailto:${business.email}?subject=Unsubscribe`} className="font-semibold underline">
              email {business.email}
            </a>{" "}
            and I&rsquo;ll take care of it. To stop texts, reply STOP to any text.
          </p>
        )}
        <p className="mt-10">
          <Link href="/privacy" className="font-semibold underline underline-offset-4">
            How Pearl Bakery uses your details
          </Link>
        </p>
      </div>
    </section>
  );
}
