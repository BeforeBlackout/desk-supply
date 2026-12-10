import { describe, expect, it } from "vitest";
import { isDateRange, presentOrderRow } from "@/lib/order-list-row";
import { shopOrder } from "./web-fixtures";

describe("presentOrderRow", () => {
  it("maps an order onto list row fields", () => {
    const row = presentOrderRow(shopOrder({ actions: ["pay"] }));
    expect(row.id).toBe("ord-1");
    expect(row.href).toBe("/orders/ord-1");
    expect(row.canPay).toBe(true);
    expect(row.orderStatus.label).toBe("Placed");
    expect(row.paymentStatus.label).toBe("Awaiting payment");
    expect(row.items).toEqual([{ productId: "keyboard", name: "Compact keyboard" }]);
    expect(row.placedLabel).toMatch(/1 Jun 2026/);
  });
});

describe("isDateRange", () => {
  it("accepts the known ranges", () => {
    expect(isDateRange("all")).toBe(true);
    expect(isDateRange("30d")).toBe(true);
    expect(isDateRange("6m")).toBe(true);
    expect(isDateRange("year")).toBe(false);
  });
});
