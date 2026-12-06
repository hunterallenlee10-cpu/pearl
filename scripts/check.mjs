#!/usr/bin/env node
// npm run check: every gate in one command, with a summary at the end.
//
//   typecheck · lint · unit tests · format check · content and safety audit
//
// The audit (scripts/audit.mts) builds the site and crawls it. Pass --quick to skip the build and
// crawl (static checks only), or set CHECK_URL to crawl a server that's already running.

import { spawnSync } from "node:child_process";

const quick = process.argv.includes("--quick");
const steps = [
  ["typecheck", "npx", ["tsc", "--noEmit"]],
  ["lint", "npx", ["eslint", ".", "--max-warnings=0"]],
  ["unit tests", "npx", ["vitest", "run"]],
  ["format", "npx", ["prettier", "--check", "."]],
  [
    "content and safety audit",
    "node",
    ["--experimental-strip-types", "--no-warnings", "scripts/audit.mts", ...(quick ? ["--quick"] : [])],
  ],
];

const results = [];
for (const [name, cmd, args] of steps) {
  const t = Date.now();
  process.stdout.write(`\n━━ ${name} ━━\n`);
  const r = spawnSync(cmd, args, { stdio: "inherit", env: process.env });
  results.push({ name, ok: r.status === 0, s: ((Date.now() - t) / 1000).toFixed(1) });
}

console.log("\n━━ npm run check ━━");
for (const r of results) console.log(`${r.ok ? "✔ pass" : "✘ FAIL"}  ${r.name.padEnd(26)} ${r.s}s`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed: 0 failures.");
process.exit(failed ? 1 : 0);
