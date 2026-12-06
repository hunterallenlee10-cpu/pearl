"use client";
import { useActionState, useState } from "react";
import { savePreferences, type PrefsState } from "@/app/actions/preferences";
import { SMS_CONSENT_TEXT } from "@/lib/contact";

export function PreferencesForm({
  token,
  email,
  phone,
  emailOptIn,
  smsOptIn,
}: {
  token: string;
  email: string | null;
  phone: string | null;
  emailOptIn: boolean;
  smsOptIn: boolean;
}) {
  const [state, action, pending] = useActionState<PrefsState, FormData>(savePreferences, null);
  const [sms, setSms] = useState(smsOptIn);
  const row =
    "flex min-h-14 cursor-pointer items-start gap-3 rounded-xl bg-white/60 px-4 py-3 ring-1 ring-crust/20 has-[:checked]:ring-2 has-[:checked]:ring-crust";
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="sms_was" value={smsOptIn ? "yes" : "no"} />
      {email && (
        <label className={row}>
          <input
            type="checkbox"
            name="email"
            value="yes"
            defaultChecked={emailOptIn}
            className="accent-crust mt-1 size-5"
          />
          <span>
            <span className="block font-semibold">Email me when orders open, plus occasional news</span>
            <span className="text-crust-soft block text-sm">To {email}</span>
          </span>
        </label>
      )}
      {phone && (
        <label className={row}>
          <input
            type="checkbox"
            name="sms"
            value="yes"
            checked={sms}
            onChange={(e) => setSms(e.target.checked)}
            className="accent-crust mt-1 size-5"
          />
          <span>
            <span className="block font-semibold">Text me when orders open</span>
            <span className="text-crust-soft block text-sm">To the number ending {phone.slice(-4)}</span>
          </span>
        </label>
      )}
      {phone && sms && !smsOptIn && (
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            name="sms_consent"
            value="yes"
            className="accent-crust mt-1 size-5 shrink-0"
          />
          <span>{SMS_CONSENT_TEXT}</span>
        </label>
      )}
      <p className="text-crust-soft text-sm">
        Order confirmations and pickup reminders for orders you place still come, so you know when to pick up.
      </p>
      <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
        {pending ? "Saving…" : "Save my preferences"}
      </button>
      {state && (
        <p
          role={state.ok ? "status" : "alert"}
          className={state.ok ? "font-semibold" : "font-semibold text-[#a3402a]"}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
