// Words the dashboard shows for each status (safe to import in client components).

export const ORDER_STATUS_LABEL: Record<string, string> = {
  pending_payment: "Waiting for payment",
  paid: "Paid",
  pay_at_pickup: "Pay at pickup",
  picked_up: "Picked up",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const DROP_STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  open: "Open",
  closed: "Closed",
  archived: "Archived",
};

export const PAYMENT_MODE_LABEL: Record<string, string> = {
  online: "Card online",
  at_pickup: "Pay at pickup",
  both: "Customer chooses",
};

export const QUOTE_STATUS_LABEL: Record<string, string> = {
  new: "New",
  quoted: "Replied",
  deposit_paid: "Deposit paid",
  declined: "Declined",
  done: "Done",
};

/** Orders that count: money taken or promised. */
export const LIVE_STATUSES = ["paid", "pay_at_pickup", "picked_up"] as const;
