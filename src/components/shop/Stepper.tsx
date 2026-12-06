"use client";

/** Round − / + stepper with 44px targets. Every button says what it does. */
export function Stepper({
  value,
  onChange,
  name,
  max,
  min = 0,
  size = "md",
}: {
  value: number;
  onChange: (n: number) => void;
  name: string;
  max?: number | null;
  min?: number;
  size?: "md" | "sm";
}) {
  const atMax = max != null && value >= max;
  const btn = "grid size-11 place-items-center rounded-full text-xl leading-none disabled:opacity-35";
  return (
    <div
      role="group"
      aria-label={`Quantity of ${name}`}
      className={`bg-flour ring-crust/25 inline-flex items-center rounded-full ring-1 ${size === "sm" ? "" : "shadow-soft"}`}
    >
      <button
        type="button"
        className={btn}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={value === 1 && min === 0 ? `Remove ${name}` : `One fewer ${name}`}
      >
        <span aria-hidden>−</span>
      </button>
      <span className="min-w-8 text-center font-semibold tabular-nums" aria-live="polite">
        <span className="sr-only">Quantity </span>
        {value}
      </span>
      <button
        type="button"
        className={btn}
        onClick={() => onChange(value + 1)}
        disabled={atMax}
        aria-label={`One more ${name}`}
      >
        <span aria-hidden>+</span>
      </button>
    </div>
  );
}
