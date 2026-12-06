"use client";

import { useActionState, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/admin-form";

// Small shared pieces for dashboard forms: a submit button that shows it's working, a form that
// reports back in words, and a two-tap confirm for things that can't be undone.

export type { ActionState };
type Action = (prev: ActionState, form: FormData) => Promise<ActionState>;

export function Submit({
  children,
  pending: pendingText = "Saving…",
  className = "btn btn-primary",
  name,
  value,
}: {
  children: ReactNode;
  pending?: string;
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending} name={name} value={value}>
      {pending ? pendingText : children}
    </button>
  );
}

export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, run] = useActionState(action, null);
  return (
    <form action={run} className={className} key={resetOnSuccess && state?.ok ? state.at : undefined}>
      {children}
      <Status state={state} />
    </form>
  );
}

export function Status({ state }: { state: ActionState }) {
  return (
    <p role="status" aria-live="polite" className="empty:hidden">
      {state ? (
        <span
          className={`mt-3 block rounded-xl p-3 ${state.ok ? "bg-[#e3eedb] text-[#2d4a1f]" : "bg-[#f6e3dc] text-[#7d2f1f]"}`}
        >
          {state.message}
        </span>
      ) : null}
    </p>
  );
}

/** First tap asks, second tap does it. */
export function ConfirmSubmit({
  children,
  confirm,
  pending,
  className = "btn btn-secondary",
}: {
  children: ReactNode;
  confirm: string;
  pending?: string;
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button type="button" className={className} onClick={() => setAsking(true)}>
        {children}
      </button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">{confirm}</span>
      <Submit className="btn btn-primary" pending={pending ?? "Working…"}>
        Yes
      </Submit>
      <button type="button" className="btn btn-secondary" onClick={() => setAsking(false)}>
        No
      </button>
    </span>
  );
}
