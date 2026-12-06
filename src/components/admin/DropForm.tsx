import type { AdminDrop, AdminProduct } from "@/lib/admin-data";
import { centsToDollars, toEasternInput } from "@/lib/admin-form";
import { formatMoney } from "@/lib/pricing";
import { PAYMENT_MODE_LABEL } from "@/lib/admin-labels";
import { saveDrop } from "@/app/admin/actions/drops";
import { ActionForm, Submit } from "./ui";

type Item = { product_id: string; price_override_cents: number | null; max_qty: number | null; sort: number };

function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  htmlFor: string;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="font-semibold">
        {label}
      </label>
      {hint ? (
        <p className="text-crust-soft text-sm" id={`${htmlFor}-hint`}>
          {hint}
        </p>
      ) : null}
      <div className="mt-1">{children}</div>
    </div>
  );
}

/** Create or edit a drop: times, pickup, payment, and which menu items are on it. */
export function DropForm({
  drop,
  items,
  products,
  stock,
  defaults,
  stripeReady,
}: {
  drop: AdminDrop | null;
  items: Item[];
  products: AdminProduct[];
  stock?: Map<string, { held: number; remaining: number | null }>;
  defaults: { place: string; address: string; tips: boolean };
  stripeReady: boolean;
}) {
  const onDrop = new Map(items.map((i) => [i.product_id, i]));
  const editableStatus = !drop || drop.storedStatus === "draft" || drop.storedStatus === "scheduled";
  // items on the drop first, in their order; then the rest of the menu
  const ordered = [
    ...items.map((i) => products.find((p) => p.id === i.product_id)).filter(Boolean),
    ...products.filter((p) => !onDrop.has(p.id) && p.active),
  ] as AdminProduct[];
  return (
    <ActionForm action={saveDrop} className="space-y-8">
      {drop ? <input type="hidden" name="id" value={drop.id} /> : null}

      <fieldset className="admin-card grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
        <legend className="font-display text-crust float-left mb-2 text-2xl sm:col-span-2">The drop</legend>
        <div className="clear-both sm:col-span-2" />
        <Field label="Name" htmlFor="title" hint='Customers see this, like "Christmas Eve pre-order".'>
          <input
            id="title"
            name="title"
            required
            maxLength={120}
            defaultValue={drop?.title}
            className="admin-field"
          />
        </Field>
        <Field label="Basket name" htmlFor="basket_label" hint='Shown as "Your Wednesday basket".'>
          <input
            id="basket_label"
            name="basket_label"
            maxLength={40}
            defaultValue={drop?.basketLabel}
            placeholder="Wednesday"
            className="admin-field"
          />
        </Field>
        <Field
          label="Short intro"
          htmlFor="intro"
          hint="Optional. One or two sentences under the pickup ticket."
        >
          <textarea
            id="intro"
            name="intro"
            rows={2}
            maxLength={600}
            defaultValue={drop?.intro ?? ""}
            className="admin-field"
          />
        </Field>
        <Field label="Private notes" htmlFor="notes" hint="Only you see these.">
          <textarea
            id="notes"
            name="notes"
            rows={2}
            maxLength={2000}
            defaultValue={drop?.notes ?? ""}
            className="admin-field"
          />
        </Field>
        {editableStatus ? (
          <Field label="Status" htmlFor="status">
            <select
              id="status"
              name="status"
              defaultValue={drop?.storedStatus ?? "draft"}
              className="admin-field"
            >
              <option value="draft">Draft: hidden until you open it</option>
              <option value="scheduled">Scheduled: opens and closes by itself at these times</option>
            </select>
          </Field>
        ) : null}
      </fieldset>

      <fieldset className="admin-card grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
        <legend className="font-display text-crust float-left mb-2 text-2xl sm:col-span-2">
          Times (Eastern)
        </legend>
        <div className="clear-both sm:col-span-2" />
        <Field label="Orders open" htmlFor="opens_at">
          <input
            id="opens_at"
            name="opens_at"
            type="datetime-local"
            required
            defaultValue={toEasternInput(drop?.opensAt)}
            className="admin-field"
          />
        </Field>
        <Field label="Order by" htmlFor="closes_at">
          <input
            id="closes_at"
            name="closes_at"
            type="datetime-local"
            required
            defaultValue={toEasternInput(drop?.closesAt)}
            className="admin-field"
          />
        </Field>
        <Field
          label="Free cancellation until"
          htmlFor="cancel_until"
          hint="Leave empty to use the order-by time."
        >
          <input
            id="cancel_until"
            name="cancel_until"
            type="datetime-local"
            defaultValue={toEasternInput(drop?.cancelUntil)}
            className="admin-field"
          />
        </Field>
        <Field label="Pickup date" htmlFor="pickup_date">
          <input
            id="pickup_date"
            name="pickup_date"
            type="date"
            required
            defaultValue={drop?.pickupDate}
            className="admin-field"
          />
        </Field>
        <Field
          label="Pickup from"
          htmlFor="pickup_window_start"
          hint="Leave both empty if the hours aren't set yet."
        >
          <input
            id="pickup_window_start"
            name="pickup_window_start"
            type="time"
            defaultValue={drop?.pickupWindowStart ?? ""}
            className="admin-field"
          />
        </Field>
        <Field label="Pickup until" htmlFor="pickup_window_end">
          <input
            id="pickup_window_end"
            name="pickup_window_end"
            type="time"
            defaultValue={drop?.pickupWindowEnd ?? ""}
            className="admin-field"
          />
        </Field>
        <Field label="Pickup place" htmlFor="pickup_place">
          <input
            id="pickup_place"
            name="pickup_place"
            maxLength={120}
            defaultValue={drop?.pickupPlace ?? defaults.place}
            className="admin-field"
          />
        </Field>
        <Field label="Pickup address" htmlFor="pickup_address">
          <input
            id="pickup_address"
            name="pickup_address"
            maxLength={200}
            defaultValue={drop?.pickupAddress ?? defaults.address}
            className="admin-field"
          />
        </Field>
      </fieldset>

      <fieldset className="admin-card space-y-3 p-5 sm:p-6">
        <legend className="font-display text-crust float-left mb-2 text-2xl">Payment</legend>
        <div className="clear-both" />
        {(["online", "at_pickup", "both"] as const).map((m) => (
          <label key={m} className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              name="payment_mode"
              value={m}
              defaultChecked={(drop?.paymentMode ?? "online") === m}
              className="size-5 accent-[var(--color-crust)]"
            />
            <span>
              <strong>{PAYMENT_MODE_LABEL[m]}</strong>
              <span className="text-crust-soft">
                {m === "online"
                  ? " (card, Apple Pay, Google Pay)"
                  : m === "at_pickup"
                    ? " (cash, Venmo or PayPal)"
                    : " (card or pay at pickup)"}
              </span>
            </span>
          </label>
        ))}
        {!stripeReady ? (
          <p className="bg-parchment rounded-xl p-3 text-sm">
            Card payments aren&apos;t connected yet, so every order is taken as pay at pickup until they are.
          </p>
        ) : null}
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="tips_enabled"
            defaultChecked={drop?.tipsEnabled ?? defaults.tips}
            className="size-5 accent-[var(--color-crust)]"
          />
          Offer tips at checkout
        </label>
      </fieldset>

      <fieldset className="admin-card p-5 sm:p-6">
        <legend className="font-display text-crust float-left mb-1 text-2xl">What&apos;s on it</legend>
        <p className="text-crust-soft clear-both mb-3 text-sm">
          Tick the items for this drop. Price is optional (leave empty to use the menu price). Limit is how
          many you can make; leave it empty for no limit.
        </p>
        <ul className="divide-crust/10 divide-y">
          {ordered.map((p) => {
            const it = onDrop.get(p.id);
            const s = stock?.get(p.id);
            return (
              <li
                key={p.id}
                className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 py-3 sm:grid-cols-[auto_1fr_8rem_7rem]"
              >
                <input
                  type="checkbox"
                  name="item"
                  value={p.id}
                  id={`item-${p.id}`}
                  defaultChecked={!!it}
                  className="size-6 accent-[var(--color-crust)]"
                />
                <label htmlFor={`item-${p.id}`} className="min-w-0">
                  <span className="font-semibold">{p.name}</span>{" "}
                  <span className="text-crust-soft">{formatMoney(p.basePriceCents)}</span>
                  {!p.active ? <span className="text-crust-soft"> (hidden on the menu)</span> : null}
                  {s && s.held ? (
                    <span className="text-crust-soft block text-sm">{s.held} ordered so far</span>
                  ) : null}
                </label>
                <label className="col-start-2 flex items-center gap-2 text-sm sm:col-start-auto">
                  <span className="w-12 sm:sr-only">Price</span>
                  <span className="sr-only"> for {p.name}</span>
                  <span aria-hidden>$</span>
                  <input
                    name={`price_${p.id}`}
                    inputMode="decimal"
                    defaultValue={centsToDollars(it?.price_override_cents)}
                    placeholder={centsToDollars(p.basePriceCents)}
                    className="admin-field min-h-11 py-1"
                  />
                </label>
                <label className="col-start-2 flex items-center gap-2 text-sm sm:col-start-auto">
                  <span className="w-12 sm:sr-only">Limit</span>
                  <span className="sr-only"> for {p.name}</span>
                  <input
                    name={`max_${p.id}`}
                    inputMode="numeric"
                    defaultValue={it?.max_qty ?? ""}
                    placeholder="No limit"
                    className="admin-field min-h-11 py-1"
                  />
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div className="bg-parchment/95 sticky bottom-20 z-10 -mx-2 flex items-center gap-3 rounded-2xl px-2 py-2 backdrop-blur md:bottom-4">
        <Submit>{drop ? "Save changes" : "Create drop"}</Submit>
      </div>
    </ActionForm>
  );
}
