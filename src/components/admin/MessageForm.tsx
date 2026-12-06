"use client";

import { ActionForm, Submit } from "./ui";
import type { ActionState } from "@/lib/admin-form";

/** Subject, message and channels, for "Orders are open" and "Running late". */
export function MessageForm({
  action,
  hidden,
  subject,
  body,
  smsReady,
  submitLabel,
  extra,
}: {
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
  hidden: Record<string, string | string[]>;
  subject: string;
  body: string;
  smsReady: boolean;
  submitLabel: string;
  extra?: React.ReactNode;
}) {
  return (
    <ActionForm action={action} className="space-y-3">
      {Object.entries(hidden).flatMap(([k, v]) =>
        (Array.isArray(v) ? v : [v]).map((x) => <input key={k + x} type="hidden" name={k} value={x} />),
      )}
      <div>
        <label className="font-semibold" htmlFor={`${submitLabel}-subject`}>
          Subject
        </label>
        <input
          id={`${submitLabel}-subject`}
          name="subject"
          defaultValue={subject}
          required
          maxLength={150}
          className="admin-field mt-1"
        />
      </div>
      <div>
        <label className="font-semibold" htmlFor={`${submitLabel}-body`}>
          Message
        </label>
        <textarea
          id={`${submitLabel}-body`}
          name="body"
          defaultValue={body}
          required
          rows={4}
          maxLength={2000}
          className="admin-field mt-1"
        />
      </div>
      <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
        <legend className="sr-only">Send by</legend>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" name="email" defaultChecked className="size-5 accent-[var(--color-crust)]" />{" "}
          Email
        </label>
        <label className={`flex min-h-11 items-center gap-2 ${smsReady ? "" : "text-crust-soft"}`}>
          <input
            type="checkbox"
            name="sms"
            defaultChecked={smsReady}
            disabled={!smsReady}
            className="size-5 accent-[var(--color-crust)]"
          />{" "}
          Text
          {smsReady ? " (only people who said yes to texts)" : " (texts are off until you connect a number)"}
        </label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Submit pending="Sending…">{submitLabel}</Submit>
        {extra}
      </div>
    </ActionForm>
  );
}
