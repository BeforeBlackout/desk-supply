import { Suspense } from "react";
import { OrdersScreen, type OrderRow } from "@/components/orders-screen";
import { AppShell } from "@/components/site-header";
import { formatPrice } from "@/lib/catalog";
import { loadOrders } from "@/lib/orders-api";
import type { ShopOrder } from "@/lib/order-record";

const placedFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function present(order: ShopOrder): OrderRow {
  const payable = order.actions.includes("pay");
  const orderStatus =
    order.status === "refunded"
      ? { label: "Refunded" as const, tone: "blue" as const }
      : order.status === "confirmed"
        ? { label: "Confirmed" as const, tone: "green" as const }
        : { label: "Placed" as const, tone: "muted" as const };
  const paymentStatus =
    order.paymentStatus === "refunded"
      ? { label: "Refunded" as const, tone: "blue" as const }
      : order.paymentStatus === "paid"
        ? { label: "Paid" as const, tone: "green" as const }
        : order.paymentStatus === "expired" || !payable
          ? { label: "Expired" as const, tone: "red" as const }
          : order.paymentStatus === "failed"
            ? { label: "Failed" as const, tone: "red" as const }
            : { label: "Awaiting payment" as const, tone: "amber" as const };
  return {
    id: order.id,
    createdAt: new Date(order.createdAt),
    placedLabel: placedFormatter.format(new Date(order.createdAt)).replace(",", ""),
    href: `/orders/${order.id}`,
    orderStatus,
    paymentStatus,
    total: formatPrice(order.totalPayableMinor / 100, order.currency),
    items: order.lines.map((line) => ({ productId: line.productId, name: line.productName })),
    payHref: payable ? `/orders/${order.id}/paying?outcome=success` : undefined,
  };
}

export default function OrdersPage() {
  return (
    <AppShell active="orders">
      <Suspense fallback={<p className="px-4 py-8 text-sm text-[#526173] sm:px-8">Loading orders…</p>}>
        <OrdersList />
      </Suspense>
    </AppShell>
  );
}

async function OrdersList() {
  const result = await loadOrders();
  const orders = result.ok ? result.value.map(present) : [];
  return <OrdersScreen orders={orders} error={result.ok ? undefined : result.message} />;
}
