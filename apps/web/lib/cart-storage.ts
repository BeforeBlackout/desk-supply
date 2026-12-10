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

export const EMPTY_CART: StoredCart = { lines: [], currency: "GBP" };

function isCurrency(value: unknown): value is CurrencyCode {
  return value === "GBP" || value === "EUR";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}

function unknownEntries(value: unknown): unknown[] | null {
  if (!Array.isArray(value)) return null;
  const entries: unknown[] = [];
  for (const entry of value) entries.push(entry);
  return entries;
}

export function readStoredCart(): StoredCart | null {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const lines = unknownEntries(parsed.lines);
    if (!lines || !isCurrency(parsed.currency)) return null;

    const quantities = new Map<string, number>();
    for (const entry of lines) {
      if (!isRecord(entry)) continue;
      const productId = entry.productId;
      const quantity = entry.quantity;
      if (typeof productId !== "string" || productId.length === 0) continue;
      if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) continue;
      quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
    }

    return {
      lines: [...quantities].map(([productId, quantity]) => ({ productId, quantity })),
      currency: parsed.currency,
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

export function subscribeCartStorage(onStoreChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key != null && event.key !== CART_STORAGE_KEY) return;
    onStoreChange();
  }
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("storage", onStorage);
  };
}
