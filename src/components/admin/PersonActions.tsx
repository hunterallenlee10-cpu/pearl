"use client";

import { useActionState } from "react";
import { optOutCustomer, saveCustomerNote } from "@/app/admin/actions/people";
import { ActionForm, ConfirmSubmit, Status, Submit } from "./ui";

export function OptOutButton({ id, channel }: { id: string; channel: "email" | "sms" }) {
  const [state, run] = useActionState(optOutCustomer, null);
  return (
    <form action={run}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="channel" value={channel} />
      <ConfirmSubmit
        confirm={`Stop ${channel === "email" ? "emails" : "texts"} to them?`}
        className="btn btn-secondary min-h-11 px-4 text-sm"
      >
        {channel === "email" ? "Stop emails" : "Stop texts"}
      </ConfirmSubmit>
      <Status state={state} />
    </form>
  );
}

export function NoteForm({ id, notes }: { id: string; notes: string | null }) {
  return (
    <ActionForm action={saveCustomerNote} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <label htmlFor="notes" className="font-semibold">
        Your note
      </label>
      <textarea
        id="notes"
        name="notes"
        rows={3}
        defaultValue={notes ?? ""}
        maxLength={2000}
        className="admin-field"
      />
      <Submit className="btn btn-secondary">Save note</Submit>
    </ActionForm>
  );
}
