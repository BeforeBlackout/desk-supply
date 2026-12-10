import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CART_STORAGE_KEY,
  EMPTY_CART,
  readStoredCart,
  subscribeCartStorage,
  writeStoredCart,
} from "@/lib/cart-storage";

describe("cart localStorage", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("returns null when nothing is stored", () => {
    expect(readStoredCart()).toBeNull();
  });

  it("exposes an empty GBP cart for the provider shell", () => {
    expect(EMPTY_CART).toEqual({ lines: [], currency: "GBP" });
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

  it("notifies on storage events for the cart key", () => {
    const onStoreChange = vi.fn<() => void>();
    const unsubscribe = subscribeCartStorage(onStoreChange);
    window.dispatchEvent(new StorageEvent("storage", { key: CART_STORAGE_KEY }));
    window.dispatchEvent(new StorageEvent("storage", { key: "other-key" }));
    expect(onStoreChange).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
