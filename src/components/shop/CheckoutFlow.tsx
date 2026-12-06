"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { basket, basketDrawer, groupsOf, itemCount, useBasket } from "@/lib/basket-store";
import { checkout, releaseAbandoned, type CheckoutResult } from "@/app/actions/checkout";
import { EMAIL_CONSENT_TEXT, SMS_REMINDER_CONSENT_TEXT } from "@/lib/contact";
import { formatMoneyExact } from "@/lib/pricing";
import { formatPickup } from "@/lib/time";
import { business } from "@/content/business";
import { BasketGroups, CheckoutProgress, TipPicker, basketSummary } from "./Basket";
import { useMounted } from "./ProductSheet";

const DETAILS_KEY = "pearl:checkout-details:v1";
const field =
  "mt-1.5 w-full rounded-xl border-0 bg-flour px-4 py-3 text-base text-crust shadow-[inset_0_0_0_1.5px_rgb(91_58_36/0.25)] placeholder:text-crust/40 focus:shadow-[inset_0_0_0_2px_var(--color-crust)] focus:outline-none aria-invalid:shadow-[inset_0_0_0_2px_#a3402a]";

type Details = {
  name: string;
  email: string;
  phone: string;
  smsReminder: boolean;
  emailOptIn: boolean;
  notes: string;
};
const EMPTY: Details = { name: "", email: "", phone: "", smsReminder: false, emailOptIn: false, notes: "" };

function Input({
  label,
  value,
  onChange,
  error,
  hint,
  optional,
  textarea,
  ...rest
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  optional?: boolean;
  textarea?: boolean;
  type?: string;
  autoComplete?: string;
  inputMode?: "email" | "tel" | "text";
  name: string;
}) {
  const id = useId();
  const described = error || hint ? `${id}-d` : undefined;
  return (
    <div>
      <label htmlFor={id} className="font-semibold">
        {label}
        {optional ? (
          <span className="text-crust-soft font-normal"> (optional)</span>
        ) : (
          <span aria-hidden className="text-wheat-ink">
            {" "}
            *
          </span>
        )}
      </label>
      {textarea ? (
        <textarea
          id={id}
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={field}
          aria-invalid={!!error || undefined}
          aria-describedby={described}
          maxLength={1000}
          name={rest.name}
        />
      ) : (
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={field}
          aria-invalid={!!error || undefined}
          aria-describedby={described}
          required={!optional}
          {...rest}
        />
      )}
      {(error || hint) && (
        <p
          id={`${id}-d`}
          className={`mt-1.5 text-sm ${error ? "font-semibold text-[#a3402a]" : "text-crust-soft"}`}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

/**
 * Checkout: step 2 (your details) and step 3 (payment). Step 1 is the basket drawer. One checkout
 * pays for every basket at once; the server splits it into one order per pickup.
 */
export function CheckoutFlow(props: {
  source: "database" | "fallback";
  cardReady: boolean;
  tipPresets?: readonly number[];
}) {
  // the basket and saved details live in the browser, so render only once there
  const mounted = useMounted();
  if (!mounted) return <p className="text-crust-soft">Loading your basket…</p>;
  return <CheckoutSteps {...props} />;
}

function readDetails(): Details {
  try {
    const raw = sessionStorage.getItem(DETAILS_KEY);
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function CheckoutSteps({
  source,
  tipPresets,
}: {
  source: "database" | "fallback";
  cardReady: boolean;
  tipPresets?: readonly number[];
}) {
  const s = useBasket();
  const router = useRouter();
  const params = useSearchParams();
  const [step, setStep] = useState<2 | 3>(2);
  const [d, setD] = useState<Details>(readDetails);
  const [method, setMethod] = useState<"online" | "at_pickup" | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<CheckoutResult | null>(null);
  const [pending, setPending] = useState(false);
  const [company, setCompany] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const cancelledRef = params.get("cancelled");

  // keep their details if they step back from Stripe's page
  useEffect(() => {
    try {
      sessionStorage.setItem(DETAILS_KEY, JSON.stringify(d));
    } catch {}
  }, [d]);
  useEffect(() => {
    if (cancelledRef) void releaseAbandoned(cancelledRef);
  }, [cancelledRef]);
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const sum = basketSummary(s);
  const n = itemCount(s);
  const choice = method && sum.choices.includes(method) ? method : (sum.choices[0] ?? null);
  const tip = choice === "online" && sum.tipsAllowed ? (s.tipCents ?? 0) : 0;
  const total = sum.subtotal + tip;
  const set = <K extends keyof Details>(k: K, v: Details[K]) => setD((x) => ({ ...x, [k]: v }));

  if (result?.ok && "requestSent" in result)
    return (
      <div
        className="bg-flour shadow-soft ring-crust/10 rounded-[var(--radius-card)] p-8 ring-1"
        role="status"
      >
        <p className="font-display text-3xl">Thank you! Your order request is sent.</p>
        <p className="mt-3 text-lg">
          I&rsquo;ll email you to confirm. Your order is reserved once you get my confirmation, and payment is
          at pickup (cash, Venmo or PayPal).
        </p>
        <Link href="/pre-order" className="btn btn-secondary mt-6">
          Back to the shop
        </Link>
      </div>
    );

  if (n === 0)
    return (
      <div className="bg-flour ring-crust/10 rounded-[var(--radius-card)] p-8 ring-1">
        <p className="font-display text-3xl">Your basket is empty.</p>
        {cancelledRef && <p className="mt-3 text-lg">Payment was cancelled and nothing was charged.</p>}
        <Link href="/pre-order" className="btn btn-primary mt-6">
          Browse the pre-order menu
        </Link>
      </div>
    );

  const validateDetails = () => {
    const e: Record<string, string> = {};
    if (!d.name.trim()) e.name = "Please add your name";
    if (!/^\S+@\S+\.\S+$/.test(d.email.trim())) e.email = "That email doesn't look right";
    if (d.smsReminder && d.phone.replace(/\D/g, "").length < 10) e.phone = "Needed for the text reminder";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!choice) return;
    setPending(true);
    setResult(null);
    const groups = groupsOf(s);
    const r = await checkout({
      lines: s.lines.map((l) => {
        const g = groups.find((x) => x.drop.id === l.dropId)?.drop;
        return {
          dropId: l.dropId,
          productId: l.productId,
          optionIds: l.optionIds,
          qty: l.qty,
          name: l.name,
          optionLabels: l.optionLabels,
          unitCents: l.unitCents,
          dropTitle: g?.title,
          pickup: g ? formatPickup(g.pickupDate, g.pickupWindowStart, g.pickupWindowEnd, true) : undefined,
        };
      }),
      name: d.name,
      email: d.email,
      phone: d.phone,
      smsReminder: d.smsReminder,
      emailOptIn: d.emailOptIn,
      notes: d.notes,
      paymentMethod: choice,
      tipCents: tip,
      company,
    }).catch((): CheckoutResult => ({
      ok: false,
      message: "We couldn't reach the bakery's server. Please try again.",
    }));
    if (r.ok && "redirect" in r) {
      if (r.external) window.location.assign(r.redirect);
      else {
        basket.clear();
        router.push(r.redirect);
      }
      return;
    }
    if (r.ok) basket.clear();
    if (!r.ok && r.mailto) window.location.href = r.mailto;
    if (!r.ok && r.fieldErrors) {
      setErrors(r.fieldErrors);
      if (["name", "email", "phone"].some((k) => r.fieldErrors?.[k])) setStep(2);
    }
    setResult(r);
    setPending(false);
  };

  const error = result && !result.ok ? result : null;

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-14">
      <div>
        <CheckoutProgress step={step} />
        <div className="mt-3">
          <button
            type="button"
            onClick={basketDrawer.open}
            className="text-crust-soft min-h-11 text-sm font-semibold underline underline-offset-4"
          >
            Edit basket
          </button>
        </div>

        {error && (
          <div role="alert" className="mt-6 rounded-xl bg-[#f6e3dc] p-4 text-[#7d2f1f]">
            <p className="font-semibold">{error.message}</p>
            {(error.code === "sold_out" || error.code === "drop_closed" || error.code === "not_on_menu") && (
              <button type="button" onClick={basketDrawer.open} className="mt-2 font-semibold underline">
                Update my basket
              </button>
            )}
            {error.mailto && (
              <p className="mt-2">
                If nothing opened,{" "}
                <a href={error.mailto} className="font-semibold underline">
                  email {business.email}
                </a>
                .
              </p>
            )}
          </div>
        )}

        {step === 2 ? (
          <form
            noValidate
            className="mt-8 space-y-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (validateDetails()) setStep(3);
            }}
          >
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="font-display text-3xl focus:outline-none focus-visible:shadow-none focus-visible:outline-none"
            >
              Your details
            </h2>
            <div className="grid gap-5 sm:grid-cols-2">
              <Input
                label="Name"
                name="name"
                autoComplete="name"
                value={d.name}
                onChange={(v) => set("name", v)}
                error={errors.name}
              />
              <Input
                label="Email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={d.email}
                onChange={(v) => set("email", v)}
                error={errors.email}
                hint="Your confirmation and receipt go here."
              />
            </div>
            <div className="max-w-sm">
              <Input
                label="Mobile number"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                optional={!d.smsReminder}
                value={d.phone}
                onChange={(v) => set("phone", v)}
                error={errors.phone}
                hint={d.smsReminder ? "For your pickup reminder text." : "Only needed for a text reminder."}
              />
            </div>
            <label className="flex min-h-11 cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={d.smsReminder}
                onChange={(e) => set("smsReminder", e.target.checked)}
                className="accent-crust mt-1 size-5 shrink-0"
              />
              <span>{SMS_REMINDER_CONSENT_TEXT}</span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={d.emailOptIn}
                onChange={(e) => set("emailOptIn", e.target.checked)}
                className="accent-crust mt-1 size-5 shrink-0"
              />
              <span>{EMAIL_CONSENT_TEXT}</span>
            </label>
            <Input
              label="Note for the baker"
              name="notes"
              optional
              textarea
              value={d.notes}
              onChange={(v) => set("notes", v)}
            />
            <div aria-hidden className="absolute left-[-9999px] h-px w-px overflow-hidden">
              <label>
                Company{" "}
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                />
              </label>
            </div>
            <button type="submit" className="btn btn-primary w-full sm:w-auto">
              Continue to payment <span aria-hidden>→</span>
            </button>
          </form>
        ) : (
          <form
            className="mt-8 space-y-7"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="font-display text-3xl focus:outline-none focus-visible:shadow-none focus-visible:outline-none"
            >
              Payment
            </h2>
            <div className="bg-parchment flex flex-wrap items-start justify-between gap-3 rounded-xl p-4">
              <div>
                <p className="font-semibold">{d.name}</p>
                <p className="text-crust-soft">{d.email}</p>
                {d.phone && <p className="text-crust-soft">{d.phone}</p>}
              </div>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="min-h-11 font-semibold underline underline-offset-4"
              >
                Edit details
              </button>
            </div>

            {sum.choices.length > 1 && (
              <fieldset>
                <legend className="font-semibold">How would you like to pay?</legend>
                <div className="mt-3 space-y-2">
                  {sum.choices.map((c) => (
                    <label
                      key={c}
                      className="has-[:checked]:ring-crust ring-crust/20 has-[:focus-visible]:outline-wheat flex min-h-14 cursor-pointer items-center gap-3 rounded-xl bg-white/60 px-4 py-3 ring-1 has-[:checked]:ring-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2"
                    >
                      <input
                        type="radio"
                        name="pay"
                        checked={choice === c}
                        onChange={() => setMethod(c)}
                        className="accent-crust size-5"
                      />
                      <span>
                        <span className="block font-semibold">
                          {c === "online" ? "Pay now by card" : "Pay at pickup"}
                        </span>
                        <span className="text-crust-soft block text-sm">
                          {c === "online"
                            ? "Card, Apple Pay or Google Pay, on Stripe's secure page"
                            : "Cash, Venmo or PayPal when you pick up"}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {sum.choices.length === 0 && (
              <p className="rounded-xl bg-[#f6e3dc] p-4 text-[#7d2f1f]">
                These pickups take payment differently, so they can&rsquo;t share one checkout. Please remove
                one and check out the other first.
              </p>
            )}

            {choice === "online" && sum.tipsAllowed && (
              <TipPicker value={s.tipCents} onChange={(c) => basket.setTip(c)} presets={tipPresets} />
            )}

            <dl className="border-crust/15 space-y-1 border-t pt-4">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd>{formatMoneyExact(sum.subtotal)}</dd>
              </div>
              {tip > 0 && (
                <div className="flex justify-between">
                  <dt>Tip</dt>
                  <dd>{formatMoneyExact(tip)}</dd>
                </div>
              )}
              <div className="font-display flex justify-between pt-1 text-2xl">
                <dt>Total</dt>
                <dd>{formatMoneyExact(total)}</dd>
              </div>
            </dl>

            {source === "fallback" ? (
              <p className="text-crust-soft">
                This sends your order to me as a request. I&rsquo;ll confirm by email, and payment is at
                pickup (cash, Venmo or PayPal).
              </p>
            ) : choice === "online" ? (
              <p className="text-crust-soft">
                You&rsquo;ll pay on Stripe&rsquo;s secure page. Your card details never touch this site.
              </p>
            ) : (
              <p className="text-crust-soft">
                Your order is reserved now. Pay at pickup: cash, Venmo or PayPal.
              </p>
            )}

            <button
              type="submit"
              disabled={pending || !choice}
              className="btn btn-primary w-full disabled:opacity-60"
            >
              {pending
                ? "One moment…"
                : source === "fallback"
                  ? "Send my order request"
                  : choice === "online"
                    ? `Pay ${formatMoneyExact(total)} securely`
                    : "Place my order"}
            </button>
          </form>
        )}
      </div>

      <aside aria-labelledby="summary-h" className="lg:sticky lg:top-24 lg:self-start">
        <h2 id="summary-h" className="eyebrow text-wheat-ink">
          Your order · {n} {n === 1 ? "item" : "items"}
        </h2>
        <div className="mt-4">
          <BasketGroups s={s} editable={false} />
        </div>
        <dl className="border-crust/15 mt-4 space-y-1 border-t pt-3">
          {tip > 0 && (
            <div className="flex justify-between">
              <dt>Tip</dt>
              <dd>{formatMoneyExact(tip)}</dd>
            </div>
          )}
          <div className="font-display flex justify-between text-xl">
            <dt>{tip > 0 ? "Total" : "Subtotal"}</dt>
            <dd>{formatMoneyExact(total)}</dd>
          </div>
        </dl>
        {sum.groups.length > 1 && (
          <p className="text-crust-soft mt-2 text-sm">One payment for {sum.groups.length} pickups.</p>
        )}
      </aside>
    </div>
  );
}
