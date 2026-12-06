import "server-only";
import { headers } from "next/headers";

// Best-effort rate limit per server instance (same pattern as the request forms):
// `max` hits per IP per `windowMs` for each named bucket.
const buckets = new Map<string, Map<string, number[]>>();

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function rateLimited(bucket: string, max = 5, windowMs = 10 * 60_000): Promise<boolean> {
  const ip = await clientIp();
  const hits = buckets.get(bucket) ?? new Map<string, number[]>();
  buckets.set(bucket, hits);
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > max;
}
