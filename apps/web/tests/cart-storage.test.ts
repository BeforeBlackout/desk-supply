import { afterEach, describe, expect, it } from "vitest";
import { CART_STORAGE_KEY, readStoredCart, writeStoredCart } from "@/lib/cart-storage";

describe("cart localStorage", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("returns null when nothing is stored", () => {
    expect(readStoredCart()).toBeNull();
  });

  it("round-trips lines and currency", () => {
    writeStoredCart({
      lines: [{ productId: "keyboard", quantity: 2 }],
      currency: "EUR",
    });
    expect(readStoredCart()).toEqual({
      lines: [{ productId: "keyboard", quantity: 2 }],
      currency: "EUR",
    });
  });

  it("merges duplicate ids and drops invalid lines", () => {
    localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify({
        currency: "GBP",
        lines: [
          { productId: "keyboard", quantity: 1 },
          { productId: "keyboard", quantity: 2 },
          { productId: "mouse", quantity: 0 },
          { quantity: 1 },
        ],
      }),
    );
    expect(readStoredCart()).toEqual({
      currency: "GBP",
      lines: [{ productId: "keyboard", quantity: 3 }],
    });
  });
});
