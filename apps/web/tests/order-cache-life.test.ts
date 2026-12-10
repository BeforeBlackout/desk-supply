import { describe, expect, it } from "vitest";
import { orderOpenLife, orderReadLife, orderSettledLife } from "@/lib/order-cache-life";

describe("orderReadLife", () => {
  it("keeps an open order on the short lifetime", () => {
    expect(orderReadLife("awaiting_payment")).toEqual(orderOpenLife);
  });

  it("keeps a confirmed or refunded order for a few hours", () => {
    expect(orderReadLife("confirmed")).toEqual(orderSettledLife);
    expect(orderReadLife("refunded")).toEqual(orderSettledLife);
  });
});
