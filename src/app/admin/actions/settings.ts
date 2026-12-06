"use server";

import { adminAction, refreshEverything } from "@/lib/admin-action";
import { bool, dollarsToCents, done, fail, str, type ActionState } from "@/lib/admin-form";
import { saveSetting } from "@/lib/settings";

export async function saveSettings(_prev: ActionState, form: FormData): Promise<ActionState> {
  return adminAction(async () => {
    const place = str(form.get("place"), 120);
    const address = str(form.get("address"), 200);
    const email = str(form.get("notify_email"), 200).toLowerCase();
    const tips = ["tip1", "tip2", "tip3"].map((k) => dollarsToCents(form.get(k)));
    if (!place || !address) return fail("Add the pickup place and address.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return fail("The new-order email address doesn't look right.");
    if (tips.some((t) => t === null || Number.isNaN(t) || t > 10000))
      return fail("Tip amounts are dollars, up to $100.");
    await saveSetting("pickup", { place, address });
    await saveSetting("reminders", {
      eveningBefore: bool(form.get("evening_before")),
      morningOf: bool(form.get("morning_of")),
    });
    await saveSetting("notifications", { email });
    await saveSetting("tips", {
      presetsCents: (tips as number[]).sort((a, b) => a - b),
      defaultEnabled: bool(form.get("tips_default")),
    });
    refreshEverything();
    return done("Settings saved.");
  });
}
