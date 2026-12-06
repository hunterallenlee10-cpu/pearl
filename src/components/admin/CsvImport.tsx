"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { guessMapping, isYes, parseCsv, type ImportField } from "@/lib/csv";
import { importCustomers, type ImportResult } from "@/app/admin/actions/people";

const FIELDS: { value: ImportField; label: string }[] = [
  { value: "ignore", label: "Don't import" },
  { value: "name", label: "Full name" },
  { value: "first_name", label: "First name" },
  { value: "last_name", label: "Last name" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "email_opt_in", label: "Agreed to marketing emails (yes/no)" },
];

export function CsvImport() {
  const [file, setFile] = useState("");
  const [rows, setRows] = useState<string[][]>([]);
  const [map, setMap] = useState<ImportField[]>([]);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, start] = useTransition();
  const headers = rows[0] ?? [];
  const body = rows.slice(1);

  async function read(f: File | undefined) {
    setResult(null);
    setError("");
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return setError("That file is over 5 MB. Split it into smaller files.");
    const parsed = parseCsv(await f.text());
    if (parsed.length < 2) return setError("That file has no rows to import.");
    if (parsed.length > 5001) return setError("Up to 5,000 people at a time, please. Split the file.");
    setFile(f.name);
    setRows(parsed);
    setMap(guessMapping(parsed[0]));
  }

  const has = (f: ImportField) => map.includes(f);
  const people = body.map((r) => {
    const get = (f: ImportField) => r[map.indexOf(f)]?.trim() ?? "";
    const name = has("name") ? get("name") : [get("first_name"), get("last_name")].filter(Boolean).join(" ");
    return {
      name,
      email: get("email"),
      phone: get("phone"),
      emailOptIn: has("email_opt_in") && isYes(get("email_opt_in")),
    };
  });
  const ready = has("email") || has("phone");

  return (
    <div className="space-y-6">
      <div className="admin-card p-5 sm:p-6">
        <h2 className="font-display text-crust mb-1 text-2xl">1. Choose the file</h2>
        <p className="text-crust-soft mb-3 text-sm">
          A .csv file, like the customer export from your old ordering page or a spreadsheet saved as CSV.
        </p>
        <label htmlFor="csv" className="sr-only">
          CSV file
        </label>
        <input
          id="csv"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => read(e.target.files?.[0])}
          className="admin-field max-w-md py-2"
        />
        {error ? (
          <p role="alert" className="mt-3 rounded-xl bg-[#f6e3dc] p-3 text-[#7d2f1f]">
            {error}
          </p>
        ) : null}
      </div>

      {headers.length ? (
        <div className="admin-card p-5 sm:p-6">
          <h2 className="font-display text-crust mb-1 text-2xl">2. Match the columns</h2>
          <p className="text-crust-soft mb-4 text-sm">
            {body.length} rows in {file}. We guessed from the column names; fix anything that&apos;s wrong.
          </p>
          <ul className="space-y-3">
            {headers.map((h, i) => (
              <li key={i} className="grid items-center gap-2 sm:grid-cols-[1fr_1fr_1.2fr]">
                <label htmlFor={`col-${i}`} className="font-semibold">
                  {h || `Column ${i + 1}`}
                </label>
                <select
                  id={`col-${i}`}
                  value={map[i]}
                  onChange={(e) =>
                    setMap((m) => m.map((v, j) => (j === i ? (e.target.value as ImportField) : v)))
                  }
                  className="admin-field"
                >
                  {FIELDS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <span className="text-crust-soft truncate text-sm">
                  e.g.{" "}
                  {body
                    .slice(0, 2)
                    .map((r) => r[i])
                    .filter(Boolean)
                    .join(", ") || "(empty)"}
                </span>
              </li>
            ))}
          </ul>
          <p className="bg-parchment mt-4 rounded-xl p-3 text-sm">
            People join your email list only if the file says they agreed to marketing emails. Nobody is added
            to the text list: US law needs their own yes for texts, so they sign up on the website.
          </p>
        </div>
      ) : null}

      {headers.length ? (
        <div className="admin-card p-5 sm:p-6">
          <h2 className="font-display text-crust mb-1 text-2xl">3. Check and import</h2>
          {ready ? (
            <>
              <p className="mb-3">
                {people.length} people, {people.filter((p) => p.emailOptIn).length} joining the email list.
                People already here are updated, never duplicated.
              </p>
              <ul className="text-crust-soft mb-4 text-sm">
                {people.slice(0, 3).map((p, i) => (
                  <li key={i}>
                    {p.name || "(no name)"} · {p.email || "(no email)"} · {p.phone || "(no phone)"}
                    {p.emailOptIn ? " · email list" : ""}
                  </li>
                ))}
              </ul>
              <button
                className="btn btn-primary"
                disabled={pending}
                onClick={() =>
                  start(async () =>
                    setResult(await importCustomers({ source: file.slice(0, 120), rows: people })),
                  )
                }
              >
                {pending ? "Importing…" : `Import ${people.length} people`}
              </button>
            </>
          ) : (
            <p className="text-[#7d2f1f]">Pick which column is the email or the phone number.</p>
          )}
          <p role="status" aria-live="polite" className="empty:hidden">
            {result ? (
              <span
                className={`mt-3 block rounded-xl p-3 ${result.ok ? "bg-[#e3eedb] text-[#2d4a1f]" : "bg-[#f6e3dc] text-[#7d2f1f]"}`}
              >
                {result.message}{" "}
                {result.ok ? (
                  <Link href="/admin/people" className="font-semibold underline">
                    See everyone
                  </Link>
                ) : null}
              </span>
            ) : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}
