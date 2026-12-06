"use server";

import { z } from "zod";
import { db } from "@/lib/supabase/server";
import { adminAction, refreshEverything } from "@/lib/admin-action";
import { assertAdmin } from "@/lib/admin";
import { done, fail, str, type ActionState } from "@/lib/admin-form";
import { normalizeEmail, normalizePhone } from "@/lib/contact";

const UUID = /^[0-9a-f-]{36}$/;

const ImportRow = z.object({
  name: z.string().max(120).default(""),
  email: z.string().max(200).default(""),
  phone: z.string().max(40).default(""),
  emailOptIn: z.boolean().default(false),
});
const ImportInput = z.object({ source: z.string().max(120), rows: z.array(ImportRow).max(5000) });

export type ImportResult = { ok: boolean; message: string; added: number; updated: number; skipped: number };

/**
 * Customers from a spreadsheet (her old platform's export, if she can get one). Email consent comes
 * across only when the file says they agreed to marketing, and the wording records where it came
 * from. Text consent is never imported: people sign up for texts themselves.
 */
export async function importCustomers(input: z.input<typeof ImportInput>): Promise<ImportResult> {
  const none = { added: 0, updated: 0, skipped: 0 };
  try {
    await assertAdmin();
  } catch {
    return { ok: false, message: "You've been signed out. Please sign in again.", ...none };
  }
  try {
    const parsed = ImportInput.safeParse(input);
    if (!parsed.success)
      return { ok: false, message: "That file couldn't be read. Check the columns and try again.", ...none };
    const { source, rows } = parsed.data;
    const clean = new Map<
      string,
      { name: string; email: string | null; phone: string | null; emailOptIn: boolean }
    >();
    let skipped = 0;
    for (const r of rows) {
      const email =
        r.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email.trim()) ? normalizeEmail(r.email) : null;
      const phone = normalizePhone(r.phone);
      if (!email && !phone) {
        skipped++;
        continue;
      }
      const key = email ?? phone!;
      const prev = clean.get(key);
      clean.set(key, {
        name: r.name.trim() || prev?.name || "",
        email,
        phone: phone ?? prev?.phone ?? null,
        emailOptIn: r.emailOptIn || !!prev?.emailOptIn,
      });
    }
    const list = [...clean.values()];
    const emails = list.map((r) => r.email).filter(Boolean) as string[];
    const phones = list.map((r) => r.phone).filter(Boolean) as string[];
    const existing = new Map<
      string,
      { id: string; name: string; email_opt_in: boolean; phone: string | null }
    >();
    for (let i = 0; i < emails.length; i += 200) {
      const { data } = await db()
        .from("customers")
        .select("id, name, email, phone, email_opt_in")
        .in("email", emails.slice(i, i + 200));
      for (const c of data ?? []) existing.set(String(c.email).toLowerCase(), c);
    }
    for (let i = 0; i < phones.length; i += 200) {
      const { data } = await db()
        .from("customers")
        .select("id, name, email, phone, email_opt_in")
        .in("phone", phones.slice(i, i + 200));
      for (const c of data ?? []) if (c.phone) existing.set(c.phone, c);
    }

    const now = new Date().toISOString();
    const wording = `Imported from ${source}: marked as agreeing to marketing emails there`;
    let added = 0;
    let updated = 0;
    for (const r of list) {
      const match = (r.email && existing.get(r.email)) || (r.phone && existing.get(r.phone)) || null;
      if (match) {
        const patch: Record<string, unknown> = {};
        if (!match.name && r.name) patch.name = r.name;
        if (!match.phone && r.phone && !existing.has(r.phone)) patch.phone = r.phone;
        // never switch someone back on who switched off here; only add consent the file records
        const { count: optedOut } = await db()
          .from("consent_events")
          .select("id", { count: "exact", head: true })
          .eq("customer_id", match.id)
          .eq("channel", "email")
          .eq("action", "opt_out");
        if (r.emailOptIn && !match.email_opt_in && !optedOut)
          Object.assign(patch, { email_opt_in: true, email_consent_at: now });
        if (Object.keys(patch).length) {
          const { error } = await db().from("customers").update(patch).eq("id", match.id);
          if (error) {
            skipped++;
            continue;
          }
          if (patch.email_opt_in)
            await db().from("consent_events").insert({
              customer_id: match.id,
              channel: "email",
              action: "opt_in",
              wording,
              source: "csv_import",
            });
          updated++;
        }
        continue;
      }
      const { data: c, error } = await db()
        .from("customers")
        .insert({
          name: r.name,
          email: r.email,
          phone: r.phone,
          email_opt_in: r.emailOptIn,
          email_consent_at: r.emailOptIn ? now : null,
          source: "import",
        })
        .select("id")
        .single();
      if (error) {
        skipped++;
        continue;
      }
      if (r.emailOptIn)
        await db()
          .from("consent_events")
          .insert({ customer_id: c.id, channel: "email", action: "opt_in", wording, source: "csv_import" });
      added++;
    }
    refreshEverything();
    return {
      ok: true,
      message: `${added} added, ${updated} updated, ${skipped} skipped (no usable email or phone).`,
      added,
      updated,
      skipped,
    };
  } catch (e) {
    console.error("customer import failed", (e as Error).message);
    return {
      ok: false,
      message: "Something went wrong part way. Anyone already added is saved; try again.",
      ...none,
    };
  }
}

/** She can switch someone off on their request (switching on needs their own consent). */
export async function optOutCustomer(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const id = str(form.get("id"));
    const channel = str(form.get("channel"));
    if (!UUID.test(id) || !["email", "sms"].includes(channel)) return fail("Unknown change.");
    const patch = channel === "email" ? { email_opt_in: false } : { sms_opt_in: false };
    const { error } = await db().from("customers").update(patch).eq("id", id);
    if (error) throw error;
    if (channel === "sms") await db().from("orders").update({ sms_reminder: false }).eq("customer_id", id);
    await db().from("consent_events").insert({
      customer_id: id,
      channel,
      action: "opt_out",
      wording: "Switched off by Pearl Bakery at the customer's request",
      source: "dashboard",
    });
    refreshEverything();
    return done(channel === "email" ? "Emails switched off for them." : "Texts switched off for them.");
  });
}

export async function saveCustomerNote(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const id = str(form.get("id"));
    if (!UUID.test(id)) return fail("That person doesn't exist.");
    const { error } = await db()
      .from("customers")
      .update({ notes: str(form.get("notes"), 2000) || null })
      .eq("id", id);
    if (error) throw error;
    refreshEverything();
    return done("Note saved.");
  });
}
