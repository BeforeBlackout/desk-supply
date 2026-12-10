import { describe, expect, it } from "vitest";
import { presentOrderStatus, presentPaymentStatus } from "@/lib/order-status";

describe("presentOrderStatus", () => {
  it("maps each order status to a label and tone", () => {
    expect(presentOrderStatus("awaiting_payment")).toEqual({ label: "Placed", tone: "muted" });
    expect(presentOrderStatus("confirmed")).toEqual({ label: "Confirmed", tone: "green" });
    expect(presentOrderStatus("refunded")).toEqual({ label: "Refunded", tone: "blue" });
  });
});

describe("presentPaymentStatus", () => {
  it("maps paid, refunded, and an open pending payment", () => {
    expect(presentPaymentStatus("paid", false)).toEqual({ label: "Paid", tone: "green" });
    expect(presentPaymentStatus("refunded", false)).toEqual({ label: "Refunded", tone: "blue" });
    expect(presentPaymentStatus("pending", true)).toEqual({ label: "Awaiting payment", tone: "amber" });
  });

  it("shows Expired when the payment expired or pay is no longer offered", () => {
    expect(presentPaymentStatus("expired", true)).toEqual({ label: "Expired", tone: "red" });
    expect(presentPaymentStatus("pending", false)).toEqual({ label: "Expired", tone: "red" });
    expect(presentPaymentStatus("failed", false)).toEqual({ label: "Expired", tone: "red" });
  });

  it("shows Failed only while the order can still be paid", () => {
    expect(presentPaymentStatus("failed", true)).toEqual({ label: "Failed", tone: "red" });
  });
});
