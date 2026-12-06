#!/usr/bin/env node
// Tiny stand-ins for Stripe, Resend and Twilio, for local and end-to-end tests only. No real
// accounts, no real money, nothing leaves this machine.
//   Stripe: Checkout Sessions, refunds, payment links. Its "pay" page plays the part of Stripe's
//           hosted checkout and sends a webhook signed exactly the way Stripe signs them.
//   Resend: POST /emails (recorded, not delivered).
//   Twilio: POST /2010-04-01/Accounts/:sid/Messages.json (recorded, not delivered).
// GET /_state shows everything recorded.
//
// Run:  FAKE_STRIPE_PORT=12111 APP_URL=http://localhost:3000 STRIPE_WEBHOOK_SECRET=whsec_test_local node scripts/fake-services.mjs
// Then start the site with STRIPE_SECRET_KEY=sk_test_fake STRIPE_API_BASE=http://127.0.0.1:12111
// (and RESEND_API_KEY=re_test_fake RESEND_BASE_URL=http://127.0.0.1:12111, TWILIO_API_BASE=... likewise).

import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.FAKE_STRIPE_PORT || 12111);
const APP_URL = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const SECRET = process.env.STRIPE_WEBHOOK_SECRET || "whsec_test_local";
const BASE = `http://127.0.0.1:${PORT}`;

const sessions = new Map();
const refunds = [];
const links = new Map();
const emails = [];
const texts = [];
const id = (p) => `${p}_test_${crypto.randomBytes(12).toString("hex")}`;

/** Stripe's form encoding: line_items[0][price_data][unit_amount]=600 */
function parseForm(body) {
  const out = {};
  for (const [k, v] of new URLSearchParams(body)) {
    const path = k.replace(/\]/g, "").split("[");
    let o = out;
    path.forEach((p, i) => {
      const last = i === path.length - 1;
      const nextIsIndex = !last && /^\d+$/.test(path[i + 1]);
      if (last) o[p] = v;
      else o = o[p] ??= nextIsIndex ? [] : {};
    });
  }
  return out;
}

function sign(payload) {
  const t = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac("sha256", SECRET).update(`${t}.${payload}`).digest("hex");
  return `t=${t},v1=${v1}`;
}

async function sendWebhook(type, object) {
  const event = {
    id: id("evt"),
    object: "event",
    api_version: "2025-01-01",
    created: Math.floor(Date.now() / 1000),
    type,
    data: { object },
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
  };
  const payload = JSON.stringify(event);
  const res = await fetch(`${APP_URL}/api/stripe/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": sign(payload) },
    body: payload,
  });
  console.log(`webhook ${type} -> ${res.status}`);
  return res.status;
}

const json = (res, code, obj) => {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
};
const amountOf = (s) =>
  s.line_items.reduce((n, l) => n + Number(l.price_data.unit_amount) * Number(l.quantity), 0);
const money = (c) => `$${(c / 100).toFixed(2)}`;
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  let body = "";
  for await (const chunk of req) body += chunk;
  const form = parseForm(body);

  // ── API ──
  if (req.method === "POST" && url.pathname === "/v1/checkout/sessions") {
    const s = {
      id: id("cs"),
      object: "checkout.session",
      mode: form.mode,
      status: "open",
      payment_status: "unpaid",
      payment_intent: null,
      payment_link: null,
      customer_email: form.customer_email,
      client_reference_id: form.client_reference_id,
      metadata: form.metadata ?? {},
      line_items: form.line_items ?? [],
      success_url: form.success_url,
      cancel_url: form.cancel_url,
      expires_at: Number(form.expires_at),
      livemode: false,
    };
    s.amount_total = amountOf(s);
    s.url = `${BASE}/pay/${s.id}`;
    sessions.set(s.id, s);
    return json(res, 200, s);
  }
  let m = url.pathname.match(/^\/v1\/checkout\/sessions\/([\w]+)$/);
  if (req.method === "GET" && m) {
    const s = sessions.get(m[1]);
    return s
      ? json(res, 200, s)
      : json(res, 404, { error: { message: "No such session", type: "invalid_request_error" } });
  }
  m = url.pathname.match(/^\/v1\/checkout\/sessions\/([\w]+)\/expire$/);
  if (req.method === "POST" && m) {
    const s = sessions.get(m[1]);
    if (!s) return json(res, 404, { error: { message: "No such session", type: "invalid_request_error" } });
    s.status = "expired";
    await sendWebhook("checkout.session.expired", s);
    return json(res, 200, s);
  }
  if (req.method === "POST" && url.pathname === "/v1/refunds") {
    const r = {
      id: id("re"),
      object: "refund",
      amount: Number(form.amount),
      payment_intent: form.payment_intent,
      status: "succeeded",
      metadata: form.metadata ?? {},
    };
    refunds.push(r);
    return json(res, 200, r);
  }
  if (req.method === "POST" && url.pathname === "/v1/payment_links") {
    const l = {
      id: id("plink"),
      object: "payment_link",
      active: true,
      metadata: form.metadata ?? {},
      line_items: form.line_items,
    };
    l.url = `${BASE}/link/${l.id}`;
    links.set(l.id, l);
    return json(res, 200, l);
  }
  if (req.method === "POST" && url.pathname === "/v1/products")
    return json(res, 200, { id: id("prod"), object: "product", name: form.name });
  if (req.method === "POST" && url.pathname === "/v1/prices")
    return json(res, 200, {
      id: id("price"),
      object: "price",
      unit_amount: Number(form.unit_amount),
      currency: "usd",
    });
  // ── Resend ──
  if (req.method === "POST" && url.pathname === "/emails") {
    const e = JSON.parse(body || "{}");
    const rec = {
      id: id("email"),
      to: e.to,
      subject: e.subject,
      text: e.text,
      headers: e.headers ?? {},
      attachments: (e.attachments ?? []).map((a) => a.filename),
    };
    emails.push(rec);
    return json(res, 200, { id: rec.id });
  }
  // ── Twilio ──
  if (req.method === "POST" && /^\/2010-04-01\/Accounts\/[^/]+\/Messages\.json$/.test(url.pathname)) {
    const f = Object.fromEntries(new URLSearchParams(body));
    const rec = { sid: `SM${crypto.randomBytes(16).toString("hex")}`, to: f.To, from: f.From, body: f.Body };
    texts.push(rec);
    return json(res, 201, rec);
  }
  if (req.method === "GET" && url.pathname === "/_state")
    return json(res, 200, {
      sessions: [...sessions.values()],
      refunds,
      links: [...links.values()],
      emails,
      texts,
    });

  // ── the hosted pages ──
  m = url.pathname.match(/^\/pay\/([\w]+)$/);
  if (m) {
    const s = sessions.get(m[1]);
    if (!s) return json(res, 404, { error: "no session" });
    if (req.method === "POST") {
      if (form.action === "cancel") {
        res.writeHead(303, { location: s.cancel_url });
        return res.end();
      }
      s.status = "complete";
      s.payment_status = "paid";
      s.payment_intent = id("pi");
      if (form.delay_webhook !== "1") await sendWebhook("checkout.session.completed", s);
      res.writeHead(303, { location: s.success_url.replace("{CHECKOUT_SESSION_ID}", s.id) });
      return res.end();
    }
    const rows = s.line_items
      .map(
        (l) =>
          `<tr><td>${esc(l.quantity)} × ${esc(l.price_data.product_data.name)}</td><td>${money(l.price_data.unit_amount * l.quantity)}</td></tr>`,
      )
      .join("");
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Test checkout</title>
<style>body{font:16px system-ui;max-width:30rem;margin:2rem auto;padding:0 1rem}td{padding:.3rem 0}td+td{text-align:right}button{font:inherit;padding:.8rem 1.2rem;margin:.3rem 0;width:100%}</style></head>
<body><p><strong>TEST MODE</strong> stand-in for Stripe Checkout. No real money.</p><h1>Pay ${money(s.amount_total)}</h1><p>${esc(s.customer_email)}</p>
<table style="width:100%">${rows}</table>
<form method="post"><p>Card 4242 4242 4242 4242</p><button name="action" value="pay">Pay ${money(s.amount_total)}</button></form>
<form method="post"><button name="action" value="cancel">Back</button></form></body></html>`);
  }
  json(res, 404, {
    error: {
      message: `fake-services: ${req.method} ${url.pathname} not implemented`,
      type: "invalid_request_error",
    },
  });
});

server.listen(PORT, "127.0.0.1", () =>
  console.log(`fake Stripe, Resend and Twilio on ${BASE}, webhooks to ${APP_URL}/api/stripe/webhook`),
);
