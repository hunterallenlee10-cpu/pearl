import "server-only";
import { revalidatePath, updateTag } from "next/cache";
import { assertAdmin } from "./admin";
import { SHOP_TAG } from "./drops";
import { fail, type ActionState } from "./admin-form";

/** Runs a dashboard action for a signed-in admin only, and turns surprises into a plain message. */
export async function adminAction(fn: () => Promise<ActionState>): Promise<ActionState> {
  try {
    await assertAdmin();
  } catch {
    return fail("You've been signed out. Please sign in again.");
  }
  try {
    return await fn();
  } catch (e) {
    // rethrow Next's redirect/notFound signals
    if (
      e &&
      typeof e === "object" &&
      "digest" in e &&
      String((e as { digest: unknown }).digest).startsWith("NEXT_")
    )
      throw e;
    console.error("dashboard action failed", (e as Error).message);
    return fail("Something went wrong and nothing was changed. Please try again.");
  }
}

/** After any change: the shop, homepage and every dashboard page pick it up. */
export function refreshEverything() {
  updateTag(SHOP_TAG); // read-your-own-writes: the shop shows her change on the next load
  revalidatePath("/admin", "layout");
}
