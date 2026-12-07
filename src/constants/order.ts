export const ORDER_STATUSES = ["pending", "accepted", "rejected", "cancelled"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

// An order in one of these states blocks a duplicate order.
export const ACTIVE_ORDER_STATUSES: OrderStatus[] = ["pending", "accepted"];