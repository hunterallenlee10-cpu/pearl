"use client";

import { useState } from "react";
import type { AdminProduct } from "@/lib/admin-data";
import { centsToDollars } from "@/lib/admin-form";
import { saveProduct } from "@/app/admin/actions/menu";
import { ActionForm, Submit } from "./ui";

type Opt =
  | AdminProduct["options"][number]
  | {
      id: "";
      tmp: number;
      groupLabel: string;
      label: string;
      helpText: null;
      priceDeltaCents: number;
      kind: "checkbox";
    };

export function ProductForm({
  product,
  allergenChoices,
}: {
  product: AdminProduct;
  allergenChoices: readonly string[];
}) {
  const [opts, setOpts] = useState<Opt[]>(product.options);
  const [removed, setRemoved] = useState<string[]>([]);
  // after a save the server sends the options back with their new ids: take those as the rows
  const [seen, setSeen] = useState(product.options);
  if (seen !== product.options) {
    setSeen(product.options);
    setOpts(product.options);
    setRemoved([]);
  }
  const add = () =>
    setOpts((o) => [
      ...o,
      {
        id: "",
        tmp: Date.now(),
        groupLabel: o.at(-1)?.groupLabel ?? "Extras",
        label: "",
        helpText: null,
        priceDeltaCents: 0,
        kind: "checkbox",
      },
    ]);
  return (
    <ActionForm action={saveProduct} className="space-y-6">
      <input type="hidden" name="id" value={product.id} />
      {removed.map((r) => (
        <input key={r} type="hidden" name="opt_remove" value={r} />
      ))}
      <fieldset className="admin-card grid gap-4 p-5 sm:grid-cols-[2fr_1fr] sm:p-6">
        <legend className="sr-only">Item</legend>
        <div>
          <label htmlFor="name" className="font-semibold">
            Name
          </label>
          <input
            id="name"
            name="name"
            required
            maxLength={120}
            defaultValue={product.name}
            className="admin-field mt-1"
          />
        </div>
        <div>
          <label htmlFor="price" className="font-semibold">
            Price ($)
          </label>
          <input
            id="price"
            name="price"
            inputMode="decimal"
            required
            defaultValue={centsToDollars(product.basePriceCents)}
            className="admin-field mt-1"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="description" className="font-semibold">
            Description
          </label>
          <textarea
            id="description"
            name="description"
            rows={3}
            maxLength={1000}
            defaultValue={product.description}
            className="admin-field mt-1"
          />
        </div>
        <label className="flex min-h-11 items-center gap-3 sm:col-span-2">
          <input
            type="checkbox"
            name="active"
            defaultChecked={product.active}
            className="size-5 accent-[var(--color-crust)]"
          />
          Show this item on the menu
        </label>
        {product.needsReview ? (
          <div className="bg-kraft rounded-xl p-3 sm:col-span-2">
            <p className="font-semibold">Please check this item.</p>
            {product.reviewNote ? <p className="text-sm">{product.reviewNote}</p> : null}
            <label className="mt-2 flex min-h-11 items-center gap-3">
              <input type="checkbox" name="reviewed" className="size-5 accent-[var(--color-crust)]" />
              I&apos;ve checked the name, price and description
            </label>
          </div>
        ) : null}
      </fieldset>

      <fieldset className="admin-card p-5 sm:p-6">
        <legend className="font-display text-crust float-left mb-1 text-2xl">Allergens</legend>
        <p className="text-crust-soft clear-both mb-3 text-sm">
          Customers only see allergens once you tick &ldquo;These are right&rdquo;.
        </p>
        <div className="flex flex-wrap gap-2">
          {allergenChoices.map((a) => (
            <label
              key={a}
              className="has-[:checked]:bg-crust has-[:checked]:text-flour ring-crust/30 has-[:focus-visible]:outline-wheat flex min-h-11 cursor-pointer items-center rounded-full bg-white px-4 font-semibold capitalize ring-1 has-[:focus-visible]:outline-3"
            >
              <input
                type="checkbox"
                name="allergens"
                value={a}
                defaultChecked={product.allergens.includes(a)}
                className="sr-only"
              />
              {a}
            </label>
          ))}
        </div>
        <label className="mt-3 flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="allergens_confirmed"
            defaultChecked={product.allergensConfirmed}
            className="size-5 accent-[var(--color-crust)]"
          />
          These are right: show them to customers
        </label>
      </fieldset>

      <fieldset className="admin-card p-5 sm:p-6">
        <legend className="font-display text-crust float-left mb-1 text-2xl">Options</legend>
        <p className="text-crust-soft clear-both mb-3 text-sm">
          Extras or choices, like &ldquo;Cinnamon swirl, +$2&rdquo;. &ldquo;Pick one&rdquo; options in the
          same group work like radio buttons.
        </p>
        <ul className="space-y-4">
          {opts.map((o, i) => (
            <li
              key={o.id || ("tmp" in o ? o.tmp : i)}
              className="bg-parchment grid gap-2 rounded-xl p-3 sm:grid-cols-[2fr_1.3fr_6rem_8rem_auto] sm:items-end"
            >
              <input type="hidden" name="opt_id" value={o.id} />
              <label className="text-sm">
                <span className="font-semibold">Option</span>
                <input name="opt_label" defaultValue={o.label} maxLength={80} className="admin-field mt-1" />
              </label>
              <label className="text-sm">
                <span className="font-semibold">Group</span>
                <input
                  name="opt_group"
                  defaultValue={o.groupLabel}
                  maxLength={60}
                  className="admin-field mt-1"
                />
              </label>
              <label className="text-sm">
                <span className="font-semibold">Extra $</span>
                <input
                  name="opt_delta"
                  inputMode="decimal"
                  defaultValue={centsToDollars(o.priceDeltaCents)}
                  className="admin-field mt-1"
                />
              </label>
              <label className="text-sm">
                <span className="font-semibold">Type</span>
                <select name="opt_kind" defaultValue={o.kind} className="admin-field mt-1">
                  <option value="checkbox">Add-on</option>
                  <option value="radio">Pick one</option>
                </select>
              </label>
              <button
                type="button"
                className="btn btn-secondary min-h-11 px-4"
                onClick={() => {
                  if (o.id) setRemoved((r) => [...r, o.id]);
                  setOpts((all) => all.filter((x) => x !== o));
                }}
              >
                Remove<span className="sr-only"> {o.label || "this option"}</span>
              </button>
              <label className="text-sm sm:col-span-5">
                <span className="font-semibold">Help text</span>{" "}
                <span className="text-crust-soft">(optional)</span>
                <input
                  name="opt_help"
                  defaultValue={o.helpText ?? ""}
                  maxLength={200}
                  className="admin-field mt-1"
                />
              </label>
            </li>
          ))}
        </ul>
        <button type="button" onClick={add} className="btn btn-secondary mt-4">
          Add an option
        </button>
      </fieldset>

      <fieldset className="admin-card space-y-3 p-5 sm:p-6">
        <legend className="font-display text-crust float-left mb-1 text-2xl">Photo labels</legend>
        <div className="clear-both" />
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="photo_is_example"
            defaultChecked={product.photoIsExample}
            className="size-5 accent-[var(--color-crust)]"
          />
          This is an example photo (shows a small &ldquo;Example photo&rdquo; tag)
        </label>
        <label className="block">
          <span className="font-semibold">Photo caption</span>{" "}
          <span className="text-crust-soft">(optional, handwritten on the photo)</span>
          <input
            name="photo_caption"
            defaultValue={product.photoCaption ?? ""}
            maxLength={200}
            className="admin-field mt-1"
          />
        </label>
      </fieldset>

      <div className="bg-parchment/95 sticky bottom-20 z-10 -mx-2 rounded-2xl px-2 py-2 backdrop-blur md:bottom-4">
        <Submit>Save item</Submit>
      </div>
    </ActionForm>
  );
}
