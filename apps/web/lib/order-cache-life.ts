import type { ShopOrder } from "@/lib/order-record";

export const ORDERS_TAG = "orders";

export function orderTag(id: string) {
  return `order:${id}`;
}

/** List pages and orders still awaiting payment. Refresh after 2 minutes, drop after 5. */
export const orderOpenLife = { stale: 60, revalidate: 120, expire: 300 };

/** Confirmed and refunded orders. Refresh after 2 hours, drop after 6. */
export const orderSettledLife = { stale: 300, revalidate: 7200, expire: 21600 };

/** A failed read. expire 0 is not stored. */
export const orderMissLife = { stale: 0, revalidate: 0, expire: 0 };

export function orderReadLife(status: ShopOrder["status"]) {
  return status === "confirmed" || status === "refunded" ? orderSettledLife : orderOpenLife;
}
