#!/usr/bin/env node
// QR code for the short order link, for the sign at the stand and printed cards.
//   npm run qr                          uses NEXT_PUBLIC_SITE_URL, else the current Vercel address
//   npm run qr -- https://example.com   any other address
// Writes public/order-qr.svg (served at /order-qr.svg). Run it again once her real domain is set,
// before anything gets printed: a printed code can't be changed.
import { writeFile } from "node:fs/promises";
import QRCode from "qrcode";

const base = (
  process.argv[2] ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://pearl-bakery-site.vercel.app"
).replace(/\/$/, "");
const url = `${base}/order`;
const svg = await QRCode.toString(url, {
  type: "svg",
  errorCorrectionLevel: "M",
  margin: 4,
  color: { dark: "#2a1b12", light: "#fbf6ee" },
});
const titled = svg.replace(
  /<svg([^>]*)>/,
  `<svg$1 role="img" aria-label="Pearl Bakery pre-order: ${url}"><title>${url}</title>`,
);
await writeFile(new URL("../public/order-qr.svg", import.meta.url), titled);
console.log(`public/order-qr.svg -> ${url}`);
