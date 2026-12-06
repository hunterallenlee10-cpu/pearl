// Small, dependency-free CSV helpers for the dashboard's exports and the customer import.

type Cell = string | number | boolean | null | undefined;

function cell(v: Cell): string {
  let s = v == null ? "" : String(v);
  // Spreadsheet apps run cells that start with these as formulas; keep them as plain text.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Cell[][]): string {
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** RFC 4180: quoted fields, doubled quotes, commas and newlines inside quotes, CRLF or LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

export type ImportField = "name" | "first_name" | "last_name" | "email" | "phone" | "email_opt_in" | "ignore";

/** A first guess at which column is which, from the header names. */
export function guessMapping(headers: string[]): ImportField[] {
  return headers.map((h) => {
    const k = h.toLowerCase().replace(/[^a-z]/g, "");
    if (/^(email|emailaddress|mail)$/.test(k)) return "email";
    if (/^(phone|phonenumber|mobile|cell|telephone)$/.test(k)) return "phone";
    if (/^(firstname|first|givenname)$/.test(k)) return "first_name";
    if (/^(lastname|last|surname|familyname)$/.test(k)) return "last_name";
    if (/^(name|fullname|customer|customername)$/.test(k)) return "name";
    if (/(marketing|subscribed|optin|acceptsmarketing|newsletter)/.test(k)) return "email_opt_in";
    return "ignore";
  });
}

const YES = /^(y|yes|true|1|subscribed|opted in|opt in|opt-in)$/i;
export const isYes = (v: string | undefined) => !!v && YES.test(v.trim());
