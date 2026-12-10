import { describe, expect, it } from "vitest";
import { emailError, formatDiscount } from "@/lib/checkout";
import { couponFit, droppedCouponMessage } from "@/lib/coupon-fit";

describe("emailError", () => {
  it("asks for an email when empty", () => {
    expect(emailError("  ")).toBe("Enter an email address.");
  });

  it("rejects a value that is not an email", () => {
    expect(emailError("ada")).toBe("Enter an email address like name@domain.com.");
  });

  it("accepts a simple email", () => {
    expect(emailError("ada@example.com")).toBeNull();
  });
});

describe("formatDiscount", () => {
  it("formats a zero discount without a minus", () => {
    expect(formatDiscount(0, "GBP")).toBe("£0.00");
  });

  it("prefixes a minus for a non-zero discount", () => {
    expect(formatDiscount(3.2, "GBP")).toMatch(/−£3.20/);
  });
});

describe("couponFit", () => {
  const furniture = { id: "stand", category: "furniture" };
  const electronics = { id: "keyboard", category: "electronics" };

  it("matches a null-category coupon to every line", () => {
    expect(couponFit(null, [{ productId: "keyboard" }], [electronics])).toBe("match");
  });

  it("matches only the coupon category", () => {
    expect(couponFit("furniture", [{ productId: "stand" }], [furniture])).toBe("match");
    expect(couponFit("furniture", [{ productId: "keyboard" }], [electronics])).toBe("none");
  });

  it("stays loading while a matching line's product is missing", () => {
    expect(couponFit("furniture", [{ productId: "stand" }], [])).toBe("loading");
  });
});

describe("droppedCouponMessage", () => {
  it("names one, two, or several codes", () => {
    expect(droppedCouponMessage(["FURN10"])).toBe("FURN10 doesn't apply to any item in this order.");
    expect(droppedCouponMessage(["FURN10", "ALL15"])).toBe(
      "FURN10 and ALL15 don't apply to any item in this order.",
    );
    expect(droppedCouponMessage(["A", "B", "C"])).toBe("A, B, and C don't apply to any item in this order.");
  });
});
