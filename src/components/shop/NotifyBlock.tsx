"use client";
import { useActionState, useEffect, useId, useState } from "react";
import { subscribe, type SubscribeResult } from "@/app/actions/subscribe";
import { SMS_CONSENT_TEXT } from "@/lib/contact";

/**
 * "Never miss the next drop.": two buttons that open an inline field (no modal). Texts need an
 * unticked consent box with the exact wording that gets stored.
 */
export function NotifyBlock({
  source,
  headingLevel = 2,
  tone = "parchment",
  className = "",
  compact = false,
}: {
  source: string;
  headingLevel?: 2 | 3;
  tone?: "parchment" | "flour" | "kraft";
  className?: string;
  /** Tighter on phones, for the top of the shop where bread should be on the first screen. */
  compact?: boolean;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const [channel, setChannel] = useState<"sms" | "email" | null>(null);
  const [state, action, pending] = useActionState<SubscribeResult | null, FormData>(subscribe, null);
  const id = useId();
  const bg = tone === "kraft" ? "kraft" : tone === "flour" ? "bg-flour" : "bg-parchment";

  useEffect(() => {
    if (state && !state.ok && state.mailto) window.location.href = state.mailto;
  }, [state]);

  return (
    <section
      aria-labelledby={`${id}-h`}
      className={`${bg} ring-crust/10 rounded-[var(--radius-card)] ring-1 sm:p-8 ${compact ? "p-4" : "p-6"} ${className}`}
    >
      <div
        className={`flex flex-col md:flex-row md:items-end md:justify-between ${compact ? "gap-3 sm:gap-5" : "gap-5"}`}
      >
        <div>
          <H
            id={`${id}-h`}
            className={`font-display leading-tight sm:text-4xl ${compact ? "text-2xl" : "text-3xl"}`}
          >
            Never miss the <em className="italic">next drop.</em>
          </H>
          <p className={`text-crust-soft mt-1 sm:mt-2 sm:text-lg ${compact ? "" : "text-lg"}`}>
            When orders open, plus occasional news.
          </p>
        </div>
        {!state?.ok && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-expanded={channel === "sms"}
              aria-controls={`${id}-form`}
              onClick={() => setChannel(channel === "sms" ? null : "sms")}
              className={`btn ${channel === "sms" ? "btn-primary" : "btn-secondary"}`}
            >
              Text me
            </button>
            <button
              type="button"
              aria-expanded={channel === "email"}
              aria-controls={`${id}-form`}
              onClick={() => setChannel(channel === "email" ? null : "email")}
              className={`btn ${channel === "email" ? "btn-primary" : "btn-secondary"}`}
            >
              Email me
            </button>
          </div>
        )}
      </div>

      <div id={`${id}-form`} aria-live="polite">
        {state?.ok ? (
          <p role="status" className="font-display mt-5 text-2xl italic">
            {state.message}
          </p>
        ) : channel ? (
          <form action={action} className="mt-6 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <input type="hidden" name="channel" value={channel} />
            <input type="hidden" name="source" value={source} />
            <div aria-hidden className="absolute left-[-9999px] h-px w-px overflow-hidden">
              <label>
                Company <input type="text" name="company" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            <div>
              <label htmlFor={`${id}-v`} className="font-semibold">
                {channel === "sms" ? "Mobile number" : "Email address"}
              </label>
              <input
                id={`${id}-v`}
                name={channel === "sms" ? "phone" : "email"}
                type={channel === "sms" ? "tel" : "email"}
                autoComplete={channel === "sms" ? "tel" : "email"}
                inputMode={channel === "sms" ? "tel" : "email"}
                required
                autoFocus
                className="bg-flour text-crust placeholder:text-crust/40 mt-1.5 w-full rounded-xl border-0 px-4 py-3 text-base shadow-[inset_0_0_0_1.5px_rgb(91_58_36/0.25)] focus:shadow-[inset_0_0_0_2px_var(--color-crust)] focus:outline-none"
                placeholder={channel === "sms" ? "10 digit mobile number" : "you@example.com"}
              />
            </div>
            <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
              {pending
                ? "Saving…"
                : channel === "sms"
                  ? "Text me when orders open"
                  : "Email me when orders open"}
            </button>
            {channel === "sms" && (
              <label className="flex min-h-11 cursor-pointer items-start gap-3 sm:col-span-2">
                <input
                  type="checkbox"
                  name="consent"
                  value="yes"
                  required
                  className="accent-crust mt-1 size-5 shrink-0"
                />
                <span>{SMS_CONSENT_TEXT}</span>
              </label>
            )}
            {state && !state.ok && (
              <p className="rounded-xl bg-[#f6e3dc] p-3 text-[#7d2f1f] sm:col-span-2">{state.message}</p>
            )}
            <p className="text-crust-soft text-sm sm:col-span-2">
              Your details stay with Pearl Bakery. Unsubscribe any time.{" "}
              <a href="/privacy" className="underline">
                Read the privacy note
              </a>
              .
            </p>
          </form>
        ) : null}
      </div>
    </section>
  );
}
