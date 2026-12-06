"use client";
import { useEffect, useState } from "react";
import { countdownLabel, countdownTone } from "@/lib/time";

const tones = {
  calm: "bg-flour text-crust ring-crust/20",
  soon: "bg-flour text-crust ring-wheat",
  today: "bg-crust text-flour ring-crust",
  closed: "bg-parchment text-crust-soft ring-crust/15",
} as const;

/**
 * "Closes tomorrow", "Closes in 14 days", "Closes in 3 hours" on the last day, "Closed" after.
 * Rendered on the server with the same wording; re-checked every 30 seconds. Screen readers hear
 * it only when the wording changes, never every tick.
 */
export function CountdownChip({
  closesAt,
  at,
  className = "",
}: {
  closesAt: string;
  at: string;
  className?: string;
}) {
  const close = new Date(closesAt);
  const [now, setNow] = useState(() => new Date(at));
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);
  const label = countdownLabel(close, now);
  const tone = countdownTone(close, now);
  return (
    <span
      className={`inline-flex min-h-8 items-center gap-2 rounded-full px-3.5 py-1 text-sm font-semibold ring-1 ${tones[tone]} ${className}`}
    >
      {tone !== "closed" && (
        <span
          aria-hidden
          className={`size-2 rounded-full ${tone === "today" ? "bg-wheat animate-pulse-dot" : "bg-wheat"}`}
        />
      )}
      <span aria-live="polite" aria-atomic="true">
        {label}
      </span>
    </span>
  );
}
