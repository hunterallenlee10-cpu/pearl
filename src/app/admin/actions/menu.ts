"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase/server";
import { adminAction, refreshEverything } from "@/lib/admin-action";
import { assertAdmin } from "@/lib/admin";
import { bool, dollarsToCents, done, fail, slugify, str, type ActionState } from "@/lib/admin-form";
import { allergenChoices } from "@/content/shop-menu";

const UUID = /^[0-9a-f-]{36}$/;
const BUCKET = "product-photos";

export async function createProduct(_prev: ActionState, form: FormData): Promise<ActionState> {
  let id: string | null = null;
  const r = await adminAction(async () => {
    const name = str(form.get("name"), 120);
    const price = dollarsToCents(form.get("price"));
    if (!name) return fail("Give it a name.");
    if (price === null || Number.isNaN(price)) return fail("Add a price in dollars, like 12 or 12.50.");
    let slug = slugify(name) || "item";
    const { data: clash } = await db().from("products").select("id").eq("slug", slug).maybeSingle();
    if (clash) slug = `${slug}-${Date.now().toString(36)}`;
    const { data, error } = await db()
      .from("products")
      .insert({ name, slug, base_price_cents: price, description: "", needs_review: false, sort: 999 })
      .select("id")
      .single();
    if (error) throw error;
    id = data.id;
    refreshEverything();
    return done("Added.");
  });
  if (id) redirect(`/admin/menu/${id}?created=1`);
  return r;
}

export async function saveProduct(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const id = str(form.get("id"));
    if (!UUID.test(id)) return fail("That item doesn't exist.");
    const name = str(form.get("name"), 120);
    const price = dollarsToCents(form.get("price"));
    if (!name) return fail("Give it a name.");
    if (price === null || Number.isNaN(price)) return fail("Add a price in dollars, like 12 or 12.50.");
    const allergens = form
      .getAll("allergens")
      .map(String)
      .filter((a) => (allergenChoices as readonly string[]).includes(a));

    // options: parallel lists from the form rows
    const ids = form.getAll("opt_id").map(String);
    const labels = form.getAll("opt_label").map((v) => str(v, 80));
    const groups = form.getAll("opt_group").map((v) => str(v, 60));
    const deltas = form.getAll("opt_delta").map((v) => dollarsToCents(v));
    const kinds = form.getAll("opt_kind").map(String);
    const helps = form.getAll("opt_help").map((v) => str(v, 200));
    const remove = new Set(form.getAll("opt_remove").map(String));
    const keep: {
      id?: string;
      key?: string;
      label: string;
      group_label: string;
      price_delta_cents: number;
      kind: string;
      help_text: string | null;
      sort: number;
    }[] = [];
    for (let i = 0; i < labels.length; i++) {
      if (!labels[i] || (ids[i] && remove.has(ids[i]))) continue;
      const delta = deltas[i];
      if (delta !== null && Number.isNaN(delta))
        return fail(`The extra price for "${labels[i]}" isn't a dollar amount.`);
      keep.push({
        ...(ids[i] && UUID.test(ids[i]) ? { id: ids[i] } : { key: slugify(labels[i]) || `option-${i}` }),
        label: labels[i],
        group_label: groups[i] || "Extras",
        price_delta_cents: delta ?? 0,
        kind: kinds[i] === "radio" ? "radio" : "checkbox",
        help_text: helps[i] || null,
        sort: i,
      });
    }

    const { error } = await db()
      .from("products")
      .update({
        name,
        description: str(form.get("description"), 1000),
        base_price_cents: price,
        allergens,
        allergens_confirmed: bool(form.get("allergens_confirmed")),
        photo_is_example: bool(form.get("photo_is_example")),
        photo_caption: str(form.get("photo_caption"), 200) || null,
        active: bool(form.get("active")),
        ...(bool(form.get("reviewed")) ? { needs_review: false } : {}),
      })
      .eq("id", id);
    if (error) throw error;

    if (remove.size) {
      const { error: e } = await db()
        .from("product_options")
        .delete()
        .eq("product_id", id)
        .in(
          "id",
          [...remove].filter((x) => UUID.test(x)),
        );
      if (e) throw e;
    }
    for (const o of keep) {
      if (o.id) {
        const { id: oid, ...rest } = o;
        const { error: e } = await db()
          .from("product_options")
          .update(rest)
          .eq("id", oid)
          .eq("product_id", id);
        if (e) throw e;
      } else {
        let key = o.key!;
        const { data: clash } = await db()
          .from("product_options")
          .select("id")
          .eq("product_id", id)
          .eq("key", key)
          .maybeSingle();
        if (clash) key = `${key}-${Date.now().toString(36)}`;
        const { error: e } = await db()
          .from("product_options")
          .insert({ ...o, key, product_id: id });
        if (e) throw e;
      }
    }
    refreshEverything();
    return done("Saved. The shop shows the change now.");
  });
}

/**
 * A photo from her phone: the browser shrinks it first, then it's cropped to 4:5, turned the
 * right way up and saved as WebP here. Sharp leaves out EXIF (location, camera) unless asked.
 */
export async function uploadPhoto(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const id = str(form.get("id"));
    const file = form.get("photo");
    if (!UUID.test(id)) return fail("That item doesn't exist.");
    if (!(file instanceof File) || !file.size) return fail("Choose a photo first.");
    if (file.size > 8 * 1024 * 1024) return fail("That photo is too big. Try a smaller one.");
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type))
      return fail("That file isn't a photo we can use (JPEG, PNG or WebP).");
    const sharp = (await import("sharp")).default;
    let out: Buffer;
    try {
      out = await sharp(Buffer.from(await file.arrayBuffer()), { failOn: "error" })
        .rotate()
        .resize({ width: 1200, height: 1500, fit: "cover", position: "attention" })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      return fail("We couldn't read that photo. Try taking a screenshot of it or another photo.");
    }
    const path = `${id}/${randomUUID()}.webp`;
    const { error: up } = await db()
      .storage.from(BUCKET)
      .upload(path, out, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
    if (up) throw up;
    const { data: p, error } = await db().from("products").select("photo_paths").eq("id", id).single();
    if (error) throw error;
    const { error: e2 } = await db()
      .from("products")
      .update({ photo_paths: [...(p.photo_paths ?? []), path] })
      .eq("id", id);
    if (e2) throw e2;
    refreshEverything();
    return done('Photo added. If it\'s not the first photo, tap "Show first" to make it the main one.');
  });
}

export async function photoAction(form: FormData) {
  await assertAdmin();
  const id = str(form.get("id"));
  const path = str(form.get("path"));
  const op = str(form.get("op"));
  if (!UUID.test(id) || !path) return;
  const { data: p, error } = await db().from("products").select("photo_paths").eq("id", id).single();
  if (error) throw error;
  const paths: string[] = p.photo_paths ?? [];
  if (!paths.includes(path)) return;
  const next = op === "first" ? [path, ...paths.filter((x) => x !== path)] : paths.filter((x) => x !== path);
  const { error: e } = await db().from("products").update({ photo_paths: next }).eq("id", id);
  if (e) throw e;
  if (op === "remove" && !path.startsWith("site:") && path.startsWith(`${id}/`))
    await db().storage.from(BUCKET).remove([path]);
  refreshEverything();
}
