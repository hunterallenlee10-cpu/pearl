import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { business } from "@/content/business";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Privacy",
  description:
    "What Pearl Bakery collects when you pre-order or sign up for updates, why, and how to unsubscribe. Card details are handled by Stripe.",
  path: "/privacy",
});

const sections: { h: string; body: React.ReactNode }[] = [
  {
    h: "What I collect",
    body: (
      <>
        When you pre-order: your name, email, and (if you give it) your mobile number, what you ordered, and
        any note for me. When you sign up for updates: your email or mobile number, and the exact wording you
        agreed to, with the date.
      </>
    ),
  },
  {
    h: "Why",
    body: (
      <>
        To make your order, have it ready at pickup, and send you a confirmation and a pickup reminder. If you
        signed up, to tell you when orders open, plus occasional news. Nothing else. I never sell or share
        your details.
      </>
    ),
  },
  {
    h: "Card payments",
    body: (
      <>
        Card payments go through Stripe&rsquo;s secure checkout page. Your card number never reaches this
        website or me; Stripe handles it under its own privacy policy.
      </>
    ),
  },
  {
    h: "Emails and texts",
    body: (
      <>
        Order emails are sent with Resend, and texts (only if you ticked the box) with Twilio. Every update
        email has a one-click unsubscribe link and a link to your preferences. To stop texts, reply STOP to
        any text.
      </>
    ),
  },
  {
    h: "Who can see it",
    body: (
      <>
        Only me, in my order dashboard. Your details are stored in a private database that the public website
        can&rsquo;t read.
      </>
    ),
  },
  {
    h: "Your choices",
    body: (
      <>
        You can change what you hear about from the preferences link in any email, or email me at{" "}
        <a href={`mailto:${business.email}`} className="text-crust font-semibold underline">
          {business.email}
        </a>{" "}
        and I&rsquo;ll update or delete your details.
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Privacy"
        title={
          <>
            Your details, <em className="italic">kept simple.</em>
          </>
        }
        intro="What I collect when you pre-order or sign up for updates, and why. In plain words."
      />
      <section aria-label="Privacy details" className="bg-parchment py-16 md:py-24">
        <div className="container-page max-w-3xl space-y-10">
          {sections.map((s) => (
            <div key={s.h}>
              <h2 className="font-display text-crust text-3xl">{s.h}</h2>
              <p className="mt-3 text-lg">{s.body}</p>
            </div>
          ))}
          <p className="text-crust-soft">
            <Link href="/pre-order" className="text-crust font-semibold underline">
              Back to pre-orders
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}
