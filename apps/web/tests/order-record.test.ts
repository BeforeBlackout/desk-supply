import { describe, expect, it } from "vitest";
import { readCustomer, readOrder, readQuote } from "@/lib/order-record";

const quote = {
  currency: "GBP",
  deliveryCountry: "GB",
  fxRate: null,
  vatRatePercent: 20,
  coupons: [{ code: "ALL15", discountPercentage: 15, category: null }],
  discountTotalMinor: 0,
  vatTotalMinor: 960,
  totalPayableMinor: 5760,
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
};

describe("readQuote and readOrder", () => {
  it("parses a quote and an order with actions", () => {
    expect(readQuote(quote)?.totalPayableMinor).toBe(5760);
    const order = readOrder({
      ...quote,
      id: "ord-1",
      customerEmail: "ada@example.com",
      customerName: "GB shopper",
      status: "awaiting_payment",
      paymentStatus: "pending",
      createdAt: "2026-06-01T12:00:00.000Z",
      expiresAt: "2026-06-01T12:10:00.000Z",
      actions: ["pay"],
    });
    expect(order?.actions).toEqual(["pay"]);
    expect(readOrder({ ...quote, id: "ord-1" })).toBeNull();
  });

  it("parses a customer with expired flags", () => {
    const customer = readCustomer({
      email: "ada@example.com",
      name: "GB shopper",
      deliveryCountry: "GB",
      orderCurrency: "GBP",
      coupons: [{ code: "FURN10", discountPercentage: 10, category: "furniture", expired: false }],
    });
    expect(customer?.email).toBe("ada@example.com");
    expect(readCustomer({ email: "ada@example.com", name: "GB shopper" })).toBeNull();
  });
});
