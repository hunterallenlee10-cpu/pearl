import { requireAdmin } from "@/lib/admin";
import { getSettings } from "@/lib/settings";
import { resendConfig, stripeConfig, twilioConfig } from "@/lib/config";
import { centsToDollars } from "@/lib/admin-form";
import { Card, PageTitle } from "@/components/admin/bits";
import { ActionForm, Submit } from "@/components/admin/ui";
import { saveSettings } from "@/app/admin/actions/settings";

export const metadata = { title: "Settings" };

function StatusCard({
  title,
  on,
  onText,
  offTitle,
  offText,
}: {
  title: string;
  on: boolean;
  onText: string;
  offTitle: string;
  offText: string;
}) {
  return (
    <Card className={on ? "" : "ring-wheat ring-2"}>
      <p className="eyebrow text-wheat-ink">{title}</p>
      <h2 className="font-display text-crust mt-1 text-2xl">{on ? "Connected" : offTitle}</h2>
      <p className="text-crust-soft mt-1">{on ? onText : offText}</p>
    </Card>
  );
}

export default async function SettingsPage() {
  const admin = await requireAdmin();
  const s = await getSettings();
  const stripe = stripeConfig();
  const sms = twilioConfig();
  const email = resendConfig();
  return (
    <>
      <PageTitle title="Settings" sub={`Signed in as ${admin.email}.`} />
      <div className="mb-8 grid gap-4 md:grid-cols-3">
        <StatusCard
          title="Card payments"
          on={stripe.ready}
          onText={
            stripe.mode === "test"
              ? "Stripe test mode: no real money moves. Going live is a separate step."
              : "Stripe is taking real payments."
          }
          offTitle="Connect your Stripe account to take card payments"
          offText={
            stripe.blockedLiveKey
              ? "A live key is set but going live hasn't been approved yet, so cards are off. Orders are pay at pickup."
              : "Until then, every order is pay at pickup (cash, Venmo or PayPal). Hunter sets this up with you."
          }
        />
        <StatusCard
          title="Texts"
          on={sms.ready}
          onText="Pickup reminders and drop news go by text to people who said yes."
          offTitle="Texts are off until you connect a number"
          offText="Phone numbers and consent are still saved, so texts can start the day a number is connected."
        />
        <StatusCard
          title="Email"
          on={email.ready}
          onText="Confirmations, reminders and drop news are sending."
          offTitle="Email isn't connected yet"
          offText="Orders are still saved here. Customers don't get confirmation emails until it's connected."
        />
      </div>
      <ActionForm action={saveSettings} className="space-y-6">
        <Card className="grid gap-4 sm:grid-cols-2">
          <h2 className="font-display text-crust text-2xl sm:col-span-2">Pickup</h2>
          <label>
            <span className="font-semibold">Place</span>
            <input
              name="place"
              defaultValue={s.pickup.place}
              required
              maxLength={120}
              className="admin-field mt-1"
            />
          </label>
          <label>
            <span className="font-semibold">Address</span>
            <input
              name="address"
              defaultValue={s.pickup.address}
              required
              maxLength={200}
              className="admin-field mt-1"
            />
          </label>
          <p className="text-crust-soft text-sm sm:col-span-2">
            New drops start with this place and address.
          </p>
        </Card>
        <Card className="space-y-2">
          <h2 className="font-display text-crust text-2xl">Pickup reminders</h2>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              name="evening_before"
              defaultChecked={s.reminders.eveningBefore}
              className="size-5 accent-[var(--color-crust)]"
            />
            The evening before pickup, around 6 PM
          </label>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              name="morning_of"
              defaultChecked={s.reminders.morningOf}
              className="size-5 accent-[var(--color-crust)]"
            />
            The morning of pickup, around 6:30 AM
          </label>
          <p className="text-crust-soft text-sm">
            Everyone gets an email. Texts go only to people who asked for a text reminder.
          </p>
        </Card>
        <Card className="grid gap-4 sm:grid-cols-2">
          <h2 className="font-display text-crust text-2xl sm:col-span-2">New order emails</h2>
          <label className="sm:col-span-2">
            <span className="font-semibold">Send new orders and cancellations to</span>
            <input
              name="notify_email"
              type="email"
              defaultValue={s.notifications.email}
              required
              className="admin-field mt-1"
            />
          </label>
        </Card>
        <Card className="space-y-3">
          <h2 className="font-display text-crust text-2xl">Tips</h2>
          <fieldset className="flex flex-wrap gap-3">
            <legend className="mb-1 font-semibold">Tip buttons at checkout ($)</legend>
            {[0, 1, 2].map((i) => (
              <label key={i} className="w-24">
                <span className="sr-only">Tip button {i + 1}</span>
                <input
                  name={`tip${i + 1}`}
                  inputMode="decimal"
                  defaultValue={centsToDollars(s.tips.presetsCents[i] ?? 0)}
                  className="admin-field"
                />
              </label>
            ))}
          </fieldset>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              name="tips_default"
              defaultChecked={s.tips.defaultEnabled}
              className="size-5 accent-[var(--color-crust)]"
            />
            Turn tips on for new drops
          </label>
        </Card>
        <Submit>Save settings</Submit>
      </ActionForm>
    </>
  );
}
