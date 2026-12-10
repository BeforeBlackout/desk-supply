import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrderDetail } from "@/components/order-detail";
import { loadOrder, refundOrder } from "@/lib/orders-api";
import { deferred, shopOrder as order } from "./web-fixtures";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
  }: {
    href: string;
    children: ReactNode;
  }) => (
    <a href={href}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn<() => void>(), push: vi.fn<() => void>() }),
}));

vi.mock("@/lib/orders-api", () => ({
  refundOrder: vi.fn<typeof refundOrder>(),
  loadOrder: vi.fn<typeof loadOrder>(),
}));

afterEach(() => vi.useRealTimers());

describe("OrderDetail actions", () => {
  it("shows pay controls when actions include pay", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T12:09:00.000Z"));
    render(<OrderDetail order={order({ actions: ["pay"] })} />);
    expect(screen.getByRole("link", { name: "Pay successfully" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Simulate failure" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request full refund" })).not.toBeInTheDocument();
  });

  it("removes payment links at the deadline and refreshes the order without a mutation", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T12:09:59.999Z"));
    const freshRead = deferred<Awaited<ReturnType<typeof loadOrder>>>();
    vi.mocked(loadOrder).mockReturnValueOnce(freshRead.promise);
    render(<OrderDetail order={order({ actions: ["pay"] })} />);
    expect(screen.getByRole("link", { name: "Pay successfully" })).toBeVisible();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(screen.queryByRole("link", { name: "Pay successfully" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Payment expired" })).toBeVisible();
    expect(loadOrder).toHaveBeenCalledWith("ord-1", true);
    await act(() => freshRead.resolve({
      ok: true, value: order({ status: "confirmed", paymentStatus: "paid", actions: ["refund"] }),
    }));
    expect(screen.getByRole("heading", { name: "Order confirmed" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Request full refund" })).toBeVisible();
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
