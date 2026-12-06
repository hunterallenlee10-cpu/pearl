import "server-only";

// Filled in by phase 5 (emails and texts). Every function here must be safe to call twice.

export async function onOrdersPlaced(groupId: string): Promise<void> {
  void groupId;
}

export async function onOrderCancelled(orderId: string): Promise<void> {
  void orderId;
}
