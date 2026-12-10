import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { OrderDetail } from "@/components/order-detail";
import type { ShopOrder } from "@/lib/order-record";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/lib/orders-api", () => ({
  refundOrder: vi.fn(),
}));

function order(overrides: Partial<ShopOrder>): ShopOrder {
  return {
    id: "ord-1",
    customerEmail: "ada@example.com",
    customerName: "GB shopper",
    status: "awaiting_payment",
    paymentStatus: "pending",
    currency: "GBP",
    deliveryCountry: "GB",
    fxRate: null,
    vatRatePercent: 20,
    coupons: [],
    discountTotalMinor: 0,
    vatTotalMinor: 960,
    totalPayableMinor: 5760,
    createdAt: "2026-06-01T12:00:00.000Z",
    expiresAt: "2026-06-01T12:10:00.000Z",
    lines: [
      {
        position: 0,
        productId: "keyboard",
        productName: "Compact keyboard",
        category: "electronics",
        quantity: 1,
        unitNetMinor: 4800,
        discountMinor: 0,
        vatMinor: 960,
        lineTotalMinor: 5760,
        converted: false,
      },
    ],
    actions: [],
    ...overrides,
  };
}

describe("OrderDetail actions", () => {
  it("shows pay controls when actions include pay", () => {
    render(<OrderDetail order={order({ actions: ["pay"] })} />);
    expect(screen.getByRole("link", { name: "Pay successfully" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Simulate failure" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request full refund" })).not.toBeInTheDocument();
  });

  it("shows the refund control when actions include refund", () => {
    render(
      <OrderDetail
        order={order({
          status: "confirmed",
          paymentStatus: "paid",
          actions: ["refund"],
        })}
      />,
    );
    expect(screen.getByRole("button", { name: "Request full refund" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Pay successfully" })).not.toBeInTheDocument();
  });

  it("hides pay and refund when actions are empty", () => {
    render(
      <OrderDetail
        order={order({
          status: "refunded",
          paymentStatus: "refunded",
          actions: [],
        })}
      />,
    );
    expect(screen.queryByRole("link", { name: "Pay successfully" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request full refund" })).not.toBeInTheDocument();
  });
});
