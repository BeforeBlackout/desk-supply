import type { ShopOrder } from "@/lib/order-record";

export type StatusTone = "muted" | "amber" | "green" | "red" | "blue";

export type OrderStatusBadge = {
  label: "Placed" | "Confirmed" | "Refunded";
  tone: StatusTone;
};

export type PaymentStatusBadge = {
  label: "Awaiting payment" | "Paid" | "Failed" | "Expired" | "Refunded";
  tone: StatusTone;
};

const orderStatusByState: Record<ShopOrder["status"], OrderStatusBadge> = {
  refunded: { label: "Refunded", tone: "blue" },
  confirmed: { label: "Confirmed", tone: "green" },
  awaiting_payment: { label: "Placed", tone: "muted" },
};

export function presentOrderStatus(status: ShopOrder["status"]): OrderStatusBadge {
  return orderStatusByState[status];
}

export function presentPaymentStatus(
  paymentStatus: ShopOrder["paymentStatus"],
  payable: boolean,
): PaymentStatusBadge {
  if (paymentStatus === "refunded") return { label: "Refunded", tone: "blue" };
  if (paymentStatus === "paid") return { label: "Paid", tone: "green" };
  if (paymentStatus === "expired" || !payable) return { label: "Expired", tone: "red" };
  if (paymentStatus === "failed") return { label: "Failed", tone: "red" };
  return { label: "Awaiting payment", tone: "amber" };
}

export function presentOrderDetailStatus({
  status,
  paymentStatus,
  actions,
}: Pick<ShopOrder, "status" | "paymentStatus" | "actions">) {
  const payable = actions.includes("pay");
  const canRefund = actions.includes("refund");
  const paid = status === "confirmed" || paymentStatus === "paid";
  const expired =
    paymentStatus === "expired" ||
    (!payable && paymentStatus !== "paid" && paymentStatus !== "refunded");
  const refunded = status === "refunded" || paymentStatus === "refunded";

  const orderBadge = presentOrderStatus(
    refunded ? "refunded" : paid ? "confirmed" : "awaiting_payment",
  );
  const paymentBadge: PaymentStatusBadge = expired
    ? { label: "Expired", tone: "red" }
    : paymentStatus === "failed"
      ? { label: "Failed", tone: "red" }
      : payable
        ? { label: "Awaiting payment", tone: "amber" }
        : refunded
          ? { label: "Refunded", tone: "blue" }
          : { label: "Paid", tone: "green" };

  return { payable, canRefund, paid, expired, refunded, orderBadge, paymentBadge };
}
