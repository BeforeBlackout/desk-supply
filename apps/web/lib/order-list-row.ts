import { formatPrice } from "@/lib/catalog";
import type { ShopOrder } from "@/lib/order-record";
import {
  presentOrderStatus,
  presentPaymentStatus,
  type StatusTone,
} from "@/lib/order-status";

export type OrderStatusLabel = "Placed" | "Confirmed" | "Refunded";
export type PaymentStatusLabel =
  | "Awaiting payment"
  | "Paid"
  | "Failed"
  | "Expired"
  | "Refunded";
export type DateRange = "all" | "30d" | "6m";

export type OrderItemPreview = {
  productId: string;
  name: string;
};

export type OrderRow = {
  id: string;
  createdAt: Date;
  placedLabel: string;
  href: string;
  orderStatus: { label: OrderStatusLabel; tone: StatusTone };
  paymentStatus: { label: PaymentStatusLabel; tone: StatusTone };
  total: string;
  items: OrderItemPreview[];
  canPay?: boolean;
};

export const SEARCH_PAUSE_MS = 300;

export const DATE_RANGE_OPTIONS: Array<{ value: DateRange; label: string }> = [
  { value: "all", label: "All" },
  { value: "30d", label: "Last 30 days" },
  { value: "6m", label: "Last 6 months" },
];

export const PREVIEW_LIMIT = 3;

const placedFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function isDateRange(value: string): value is DateRange {
  return value === "all" || value === "30d" || value === "6m";
}

export function presentOrderRow(order: ShopOrder): OrderRow {
  const payable = order.actions.includes("pay");
  const orderStatus = presentOrderStatus(order.status);
  const paymentStatus = presentPaymentStatus(order.paymentStatus, payable);
  return {
    id: order.id,
    createdAt: new Date(order.createdAt),
    placedLabel: placedFormatter
      .format(new Date(order.createdAt))
      .replace(",", ""),
    href: `/orders/${order.id}`,
    orderStatus,
    paymentStatus,
    total: formatPrice(order.totalPayableMinor / 100, order.currency),
    items: order.lines.map((line) => ({
      productId: line.productId,
      name: line.productName,
    })),
    canPay: payable,
  };
}
