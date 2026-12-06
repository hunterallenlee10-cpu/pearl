// Plain, warm emails in her colours. Every email has an HTML and a text version, and no
// em dashes or double hyphens (the audit checks this file).
import { business, maps } from "@/content/business";
import { formatMoneyExact } from "../pricing";
import { formatDeadlineLong, formatPickup } from "../time";

const C = {
  flour: "#fbf6ee",
  parchment: "#f3eadb",
  kraft: "#e4d2b4",
  crust: "#5b3a24",
  soft: "#7a5a43",
  wheatInk: "#8a6131",
};

export type Email = { subject: string; html: string; text: string };

export type EmailOrder = {
  number: string;
  status: string;
  paymentMethod: "online" | "at_pickup";
  tipCents: number;
  totalCents: number;
  refundedCents?: number;
  drop: {
    title: string;
    basketLabel: string;
    pickupDate: string;
    pickupWindowStart: string | null;
    pickupWindowEnd: string | null;
    pickupPlace: string;
    pickupAddress: string;
    cancelUntil: string;
  };
  items: { name: string; options: string[]; unitCents: number; qty: number }[];
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(opts: { preheader: string; body: string; footer?: string }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light">
<title>Pearl Bakery</title></head>
<body style="margin:0;padding:0;background:${C.parchment};color:${C.crust};font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.55">
<span style="display:none;max-height:0;overflow:hidden">${esc(opts.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.parchment}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:8px 4px 18px;font-family:Georgia,'Times New Roman',serif;font-size:28px;font-style:italic;color:${C.crust}">Pearl Bakery</td></tr>
<tr><td style="background:${C.flour};border-radius:18px;padding:28px 26px">${opts.body}</td></tr>
<tr><td style="padding:18px 6px;font-size:13px;color:${C.soft}">
${opts.footer ?? ""}
Pearl Bakery, ${esc(business.address.oneLine)}<br>
<a href="mailto:${business.email}" style="color:${C.soft}">${business.email}</a> &middot; ${esc(business.phone)}
</td></tr></table></td></tr></table></body></html>`;
}

const h1 = (t: string) =>
  `<h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:28px;line-height:1.2;color:${C.crust}">${t}</h1>`;
const p = (t: string) => `<p style="margin:0 0 14px">${t}</p>`;
const button = (href: string, label: string) =>
  `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:${C.crust};color:${C.flour};text-decoration:none;font-weight:600;padding:13px 22px;border-radius:999px">${esc(label)}</a></p>`;

function ticketHtml(o: EmailOrder) {
  const pickup = formatPickup(o.drop.pickupDate, o.drop.pickupWindowStart, o.drop.pickupWindowEnd);
  const rows = o.items
    .map(
      (i) =>
        `<tr><td style="padding:4px 0">${i.qty} &times; ${esc(i.name)}${i.options.length ? ` <span style="color:${C.soft}">(${esc(i.options.join(", "))})</span>` : ""}</td><td align="right" style="padding:4px 0;white-space:nowrap">${formatMoneyExact(i.unitCents * i.qty)}</td></tr>`,
    )
    .join("");
  const tip = o.tipCents
    ? `<tr><td style="padding:4px 0">Tip for the baker</td><td align="right">${formatMoneyExact(o.tipCents)}</td></tr>`
    : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.kraft};border-radius:14px;margin:18px 0"><tr><td style="padding:18px 20px">
<p style="margin:0;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:${C.wheatInk}">Order ${esc(o.number)}</p>
<p style="margin:6px 0 2px;font-family:Georgia,'Times New Roman',serif;font-size:22px">${esc(o.drop.title)}</p>
<p style="margin:0 0 10px"><strong>Pick up:</strong> ${esc(pickup)}<br>${esc(o.drop.pickupPlace)}, ${esc(o.drop.pickupAddress)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px">${rows}${tip}
<tr><td style="padding:8px 0 0;border-top:1px solid ${C.soft};font-weight:600">Total</td><td align="right" style="padding:8px 0 0;border-top:1px solid ${C.soft};font-weight:600">${formatMoneyExact(o.totalCents)}</td></tr></table>
<p style="margin:10px 0 0;font-weight:600">${o.paymentMethod === "online" ? "Paid by card" : "Pay at pickup: cash, Venmo or PayPal"}</p>
</td></tr></table>`;
}

function ticketText(o: EmailOrder) {
  return [
    `Order ${o.number}: ${o.drop.title}`,
    `Pick up: ${formatPickup(o.drop.pickupDate, o.drop.pickupWindowStart, o.drop.pickupWindowEnd)}`,
    `${o.drop.pickupPlace}, ${o.drop.pickupAddress}`,
    ...o.items.map(
      (i) =>
        `  ${i.qty} x ${i.name}${i.options.length ? ` (${i.options.join(", ")})` : ""}  ${formatMoneyExact(i.unitCents * i.qty)}`,
    ),
    ...(o.tipCents ? [`  Tip for the baker  ${formatMoneyExact(o.tipCents)}`] : []),
    `  Total  ${formatMoneyExact(o.totalCents)}`,
    o.paymentMethod === "online" ? "Paid by card" : "Pay at pickup: cash, Venmo or PayPal",
  ].join("\n");
}

const textFooter = `\n\nPearl Bakery, ${business.address.oneLine}\n${business.email} · ${business.phone}`;

// ── Customer: order confirmation ──
export function orderConfirmation(args: { name: string; orders: EmailOrder[]; orderUrl: string }): Email {
  const first = args.name.split(" ")[0] || "there";
  const nums = args.orders.map((o) => o.number).join(" and ");
  const cancel = args.orders
    .map((o) => `${o.number}: free cancellation until ${formatDeadlineLong(new Date(o.drop.cancelUntil))}`)
    .join("<br>");
  return {
    subject: `Your Pearl Bakery order ${nums}`,
    html: layout({
      preheader: `Order ${nums} is confirmed. See you at pickup.`,
      body: [
        h1(`Thank you, ${esc(first)}. <em>See you at pickup.</em>`),
        p(
          args.orders.length > 1
            ? `Your order is confirmed and split into ${args.orders.length} pickups, one for each day.`
            : "Your order is confirmed.",
        ),
        ...args.orders.map(ticketHtml),
        p(`<span style="color:${C.soft}">${cancel}</span>`),
        button(args.orderUrl, "View, cancel or change my order"),
        p(
          `The calendar file is attached. <a href="${maps.google}" style="color:${C.crust}">Directions to the farmstand</a>.`,
        ),
        p(`Questions? Just reply to this email.`),
      ].join(""),
    }),
    text:
      [
        `Thank you, ${first}. See you at pickup.`,
        "",
        ...args.orders.flatMap((o) => [ticketText(o), ""]),
        ...args.orders.map(
          (o) => `${o.number}: free cancellation until ${formatDeadlineLong(new Date(o.drop.cancelUntil))}`,
        ),
        "",
        `View, cancel or change your order: ${args.orderUrl}`,
        `Directions: ${maps.google}`,
        "Questions? Just reply to this email.",
      ].join("\n") + textFooter,
  };
}

// ── Baker: new order alert ──
export function newOrderAlert(args: {
  customer: { name: string; email: string | null; phone: string | null };
  notes: string | null;
  orders: EmailOrder[];
  adminUrl: string;
}): Email {
  const total = args.orders.reduce((s, o) => s + o.totalCents, 0);
  const who = [args.customer.name, args.customer.email, args.customer.phone].filter(Boolean).join(" · ");
  return {
    subject: `New order ${args.orders.map((o) => o.number).join(", ")} from ${args.customer.name} (${formatMoneyExact(total)})`,
    html: layout({
      preheader: `${args.customer.name} ordered for ${args.orders.map((o) => o.drop.basketLabel).join(" and ")}.`,
      body: [
        h1("New order"),
        p(esc(who)),
        ...(args.notes ? [p(`<strong>Note:</strong> ${esc(args.notes)}`)] : []),
        ...args.orders.map(ticketHtml),
        button(args.adminUrl, "Open the dashboard"),
      ].join(""),
    }),
    text:
      [
        "New order",
        who,
        ...(args.notes ? [`Note: ${args.notes}`] : []),
        "",
        ...args.orders.flatMap((o) => [ticketText(o), ""]),
        `Dashboard: ${args.adminUrl}`,
      ].join("\n") + textFooter,
  };
}

// ── Customer: pickup reminder ──
export function pickupReminder(args: {
  name: string;
  order: EmailOrder;
  when: "tomorrow" | "today";
  orderUrl: string;
}): Email {
  const first = args.name.split(" ")[0] || "there";
  const o = args.order;
  const pickup = formatPickup(o.drop.pickupDate, o.drop.pickupWindowStart, o.drop.pickupWindowEnd);
  return {
    subject: `Pickup ${args.when}: your Pearl Bakery order ${o.number}`,
    html: layout({
      preheader: `${pickup} at ${o.drop.pickupPlace}.`,
      body: [
        h1(`See you ${args.when}, ${esc(first)}.`),
        p(`Your order is ready for pickup ${args.when === "today" ? "today" : "tomorrow"}.`),
        ticketHtml(o),
        button(maps.google, "Directions"),
        p(`<a href="${esc(args.orderUrl)}" style="color:${C.crust}">View my order</a>`),
      ].join(""),
    }),
    text:
      [
        `See you ${args.when}, ${first}.`,
        "",
        ticketText(o),
        "",
        `Directions: ${maps.google}`,
        `Your order: ${args.orderUrl}`,
      ].join("\n") + textFooter,
  };
}

export function pickupReminderSms(order: EmailOrder, when: "tomorrow" | "today"): string {
  const pickup = formatPickup(
    order.drop.pickupDate,
    order.drop.pickupWindowStart,
    order.drop.pickupWindowEnd,
    true,
  );
  return `Pearl Bakery: your order ${order.number} is ready for pickup ${when}, ${pickup} at the farmstand. Reply STOP to stop texts.`;
}

// ── Customer: cancellation and refund ──
export function cancellation(args: { name: string; order: EmailOrder; refundedCents: number }): Email {
  const first = args.name.split(" ")[0] || "there";
  const refund = args.refundedCents
    ? `Your refund of ${formatMoneyExact(args.refundedCents)} is on its way back to your card. It usually shows within 5 to 10 days.`
    : "Nothing was charged.";
  return {
    subject: `Cancelled: Pearl Bakery order ${args.order.number}`,
    html: layout({
      preheader: refund,
      body: [
        h1(`Order ${esc(args.order.number)} is cancelled.`),
        p(`Hi ${esc(first)}, your order for ${esc(args.order.drop.title)} is cancelled. ${esc(refund)}`),
        p("Hope to bake for you another week."),
      ].join(""),
    }),
    text: `Order ${args.order.number} is cancelled.\n\nHi ${first}, your order for ${args.order.drop.title} is cancelled. ${refund}\n\nHope to bake for you another week.${textFooter}`,
  };
}

export function cancellationAlert(args: {
  customer: string;
  order: EmailOrder;
  refundedCents: number;
}): Email {
  const line = `${args.customer} cancelled ${args.order.number} (${args.order.drop.title})${args.refundedCents ? `, refunded ${formatMoneyExact(args.refundedCents)}` : ""}.`;
  return {
    subject: `Cancelled: ${args.order.number} from ${args.customer}`,
    html: layout({
      preheader: line,
      body: [h1("Order cancelled"), p(esc(line)), ticketHtml(args.order)].join(""),
    }),
    text: `${line}\n\n${ticketText(args.order)}${textFooter}`,
  };
}

// ── Subscribers: "Orders are open" and other news ──
export function announcement(args: {
  subject: string;
  body: string;
  ctaUrl?: string;
  ctaLabel?: string;
  unsubscribeUrl: string;
  preferencesUrl: string;
}): Email {
  const paras = args.body
    .split(/\n{2,}/)
    .map((x) => x.trim())
    .filter(Boolean);
  const footer = `You're getting this because you asked to hear when orders open. <a href="${esc(args.unsubscribeUrl)}" style="color:${C.soft}">Unsubscribe</a> &middot; <a href="${esc(args.preferencesUrl)}" style="color:${C.soft}">Email and text preferences</a><br><br>`;
  return {
    subject: args.subject,
    html: layout({
      preheader: paras[0] ?? args.subject,
      body: [
        h1(esc(args.subject)),
        ...paras.map((x) => p(esc(x).replace(/\n/g, "<br>"))),
        ...(args.ctaUrl ? [button(args.ctaUrl, args.ctaLabel ?? "Order now")] : []),
      ].join(""),
      footer,
    }),
    text:
      [
        args.subject,
        "",
        ...paras.flatMap((x) => [x, ""]),
        ...(args.ctaUrl ? [`${args.ctaLabel ?? "Order now"}: ${args.ctaUrl}`, ""] : []),
        `Unsubscribe: ${args.unsubscribeUrl}`,
        `Preferences: ${args.preferencesUrl}`,
      ].join("\n") + textFooter,
  };
}

// ── Customer: quote with an optional deposit link ──
export function quoteReply(args: {
  name: string;
  message: string;
  quotedCents: number | null;
  depositCents: number | null;
  depositUrl: string | null;
}): Email {
  const first = args.name.split(" ")[0] || "there";
  const paras = args.message
    .split(/\n{2,}/)
    .map((x) => x.trim())
    .filter(Boolean);
  const price = args.quotedCents ? `Price: ${formatMoneyExact(args.quotedCents)}` : "";
  const deposit =
    args.depositCents && args.depositUrl
      ? `A deposit of ${formatMoneyExact(args.depositCents)} holds your date.`
      : "";
  return {
    subject: "About your Pearl Bakery request",
    html: layout({
      preheader: price || paras[0] || "A reply about your request",
      body: [
        h1(`Hi ${esc(first)},`),
        ...paras.map((x) => p(esc(x).replace(/\n/g, "<br>"))),
        ...(price ? [p(`<strong>${esc(price)}</strong>`)] : []),
        ...(deposit
          ? [
              p(esc(deposit)),
              button(args.depositUrl!, `Pay the ${formatMoneyExact(args.depositCents!)} deposit`),
            ]
          : []),
        p("Just reply to this email with any questions."),
      ].join(""),
    }),
    text:
      [
        `Hi ${first},`,
        "",
        ...paras.flatMap((x) => [x, ""]),
        ...(price ? [price] : []),
        ...(deposit ? [deposit, `Pay the deposit: ${args.depositUrl}`] : []),
        "",
        "Just reply to this email with any questions.",
      ].join("\n") + textFooter,
  };
}
