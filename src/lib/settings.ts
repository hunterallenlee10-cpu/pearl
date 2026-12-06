import "server-only";
import { db } from "./supabase/server";
import { business } from "@/content/business";
import { pickupPlace } from "@/content/shop-menu";

// Her settings, with sensible defaults if a row is missing.
export type Settings = {
  pickup: { place: string; address: string };
  reminders: { eveningBefore: boolean; morningOf: boolean };
  notifications: { email: string };
  tips: { presetsCents: number[]; defaultEnabled: boolean };
};

export const DEFAULT_SETTINGS: Settings = {
  pickup: { place: pickupPlace, address: business.address.oneLine },
  reminders: { eveningBefore: true, morningOf: false },
  notifications: { email: business.email },
  tips: { presetsCents: [100, 200, 500], defaultEnabled: true },
};

export async function getSettings(): Promise<Settings> {
  const { data, error } = await db().from("settings").select("key, value");
  if (error) throw error;
  const out = structuredClone(DEFAULT_SETTINGS) as Record<string, unknown>;
  for (const r of data ?? [])
    if (r.key in out) out[r.key] = { ...(out[r.key] as object), ...(r.value as object) };
  return out as Settings;
}

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  const { error } = await db().from("settings").upsert({ key, value }, { onConflict: "key" });
  if (error) throw error;
}
