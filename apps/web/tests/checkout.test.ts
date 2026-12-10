import { describe, expect, it } from "vitest";
import {
  buildCheckoutSummaryLines,
  checkoutSummaryPending,
  emailError,
  formatCheckoutSubtotal,
  formatDiscount,
  pruneAppliedCoupons,
  validateCouponApply,
} from "@/lib/checkout";
import { couponFit, droppedCouponMessage } from "@/lib/coupon-fit";
import { customer } from "./web-fixtures";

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

describe("validateCouponApply", () => {
  const furniture = { id: "stand", name: "Stand", shortDescription: "", category: "furniture" as const, unitNetMinor: 3200, convertedFrom: null };
  const lines = [{ productId: "stand", quantity: 1 }];

  it("rejects an empty draft", () => {
    expect(validateCouponApply({
      draft: "  ",
      shopper: customer,
      applied: [],
      lines,
      products: [furniture],
      catalogError: null,
    })).toEqual({ ok: false, message: "Enter a coupon code." });
  });

  it("accepts a matching coupon", () => {
    expect(validateCouponApply({
      draft: "ALL10",
      shopper: customer,
      applied: [],
      lines,
      products: [furniture],
      catalogError: null,
    })).toEqual({ ok: true, code: "ALL10" });
  });

  it("rejects a duplicate code", () => {
    expect(validateCouponApply({
      draft: "ALL10",
      shopper: customer,
      applied: ["ALL10"],
      lines,
      products: [furniture],
      catalogError: null,
    })).toEqual({ ok: false, message: "This coupon is already applied." });
  });
});

describe("pruneAppliedCoupons", () => {
  const furniture = { id: "stand", name: "Stand", shortDescription: "", category: "furniture" as const, unitNetMinor: 3200, convertedFrom: null };
  const shopper = {
    ...customer,
    coupons: [
      { code: "FURN10", discountPercentage: 10, category: "furniture", expired: false },
      { code: "ALL15", discountPercentage: 15, category: null, expired: false },
    ],
  };

  it("keeps matching codes and drops the rest", () => {
    expect(pruneAppliedCoupons(
      ["FURN10", "ALL15"],
      shopper,
      [{ productId: "keyboard" }],
      [{ id: "keyboard", name: "Keyboard", shortDescription: "", category: "electronics", unitNetMinor: 4800, convertedFrom: null }],
    )).toEqual({ kept: ["ALL15"], dropped: ["FURN10"] });
  });

  it("keeps a furniture coupon when the cart matches", () => {
    expect(pruneAppliedCoupons(["FURN10"], shopper, [{ productId: "stand" }], [furniture]))
      .toEqual({ kept: ["FURN10"], dropped: [] });
  });
});

describe("buildCheckoutSummaryLines", () => {
  const product = {
    id: "keyboard",
    name: "Compact keyboard",
    shortDescription: "",
    category: "electronics" as const,
    unitNetMinor: 4800,
    convertedFrom: null,
  };

  it("uses quote lines when a quote exists", () => {
    const quote = {
      currency: "GBP" as const,
      deliveryCountry: "GB" as const,
      fxRate: null,
      vatRatePercent: 20,
      coupons: [],
      discountTotalMinor: 0,
      vatTotalMinor: 960,
      totalPayableMinor: 5760,
      lines: [{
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
      }],
    };
    expect(buildCheckoutSummaryLines(quote, [], [])).toEqual([{
      productId: "keyboard",
      name: "Compact keyboard",
      quantity: 1,
      amountMinor: 4800,
    }]);
  });

  it("falls back to catalog products", () => {
    expect(buildCheckoutSummaryLines(null, [{ productId: "keyboard", quantity: 2 }], [product])).toEqual([{
      productId: "keyboard",
      name: "Compact keyboard",
      quantity: 2,
      amountMinor: 9600,
    }]);
  });

  it("marks a pending summary when names are missing", () => {
    const lines = buildCheckoutSummaryLines(null, [{ productId: "keyboard", quantity: 1 }], []);
    expect(checkoutSummaryPending(null, [{ productId: "keyboard" }], lines)).toBe(true);
    expect(formatCheckoutSubtotal(lines, "GBP")).toBe("Unavailable");
  });
});
