import type { CurrencyCode } from "@/lib/catalog";

export const CART_STORAGE_KEY = "desk-supply-cart";

export type StoredCartLine = {
  productId: string;
  quantity: number;
};

export type StoredCart = {
  lines: StoredCartLine[];
  currency: CurrencyCode;
};

function isCurrency(value: unknown): value is CurrencyCode {
  return value === "GBP" || value === "EUR";
}

export function readStoredCart(): StoredCart | null {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as { lines?: unknown; currency?: unknown };
    if (!Array.isArray(record.lines) || !isCurrency(record.currency)) return null;

    const quantities = new Map<string, number>();
    for (const entry of record.lines) {
      if (!entry || typeof entry !== "object") continue;
      const line = entry as { productId?: unknown; quantity?: unknown };
      if (typeof line.productId !== "string" || line.productId.length === 0) continue;
      if (typeof line.quantity !== "number" || !Number.isInteger(line.quantity) || line.quantity < 1) {
        continue;
      }
      quantities.set(line.productId, (quantities.get(line.productId) ?? 0) + line.quantity);
    }

    return {
      lines: [...quantities].map(([productId, quantity]) => ({ productId, quantity })),
      currency: record.currency,
    };
  } catch {
    return null;
  }
}

export function writeStoredCart(cart: StoredCart) {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // A full or blocked store leaves the in-memory cart working for this visit.
  }
}
