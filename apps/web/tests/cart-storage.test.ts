import { afterEach, describe, expect, it } from "vitest";
import {
  CART_STORAGE_KEY,
  getCartSnapshot,
  getServerCartSnapshot,
  readStoredCart,
  updateCartCurrency,
  updateCartLines,
  writeStoredCart,
} from "@/lib/cart-storage";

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

  it("keeps one snapshot until a cart change writes through", () => {
    expect(getServerCartSnapshot()).toEqual({ lines: [], currency: "GBP" });
    updateCartLines(() => [{ productId: "lamp", quantity: 1 }]);
    updateCartCurrency("EUR");
    const first = getCartSnapshot();
    expect(first).toEqual({
      lines: [{ productId: "lamp", quantity: 1 }],
      currency: "EUR",
    });
    expect(getCartSnapshot()).toBe(first);
    updateCartLines((lines) => [...lines, { productId: "mouse", quantity: 2 }]);
    expect(readStoredCart()).toEqual({
      lines: [
        { productId: "lamp", quantity: 1 },
        { productId: "mouse", quantity: 2 },
      ],
      currency: "EUR",
    });
  });
});
