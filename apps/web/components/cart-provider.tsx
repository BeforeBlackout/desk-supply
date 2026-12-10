"use client";

import {
  createContext,
  Suspense,
  use,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { browser } from "react-dom";
import { useCartPricing } from "@/hooks/use-cart-pricing";
import { useCartToasts, type Toast } from "@/hooks/use-cart-toasts";
import { useDrawerChrome } from "@/hooks/use-drawer-chrome";
import type { CurrencyCode } from "@/lib/catalog";
import type { CatalogRecord } from "@/lib/catalog-record";
import { buildCartEntries, type CartEntry } from "@/lib/cart-entries";
import {
  EMPTY_CART,
  readStoredCart,
  subscribeCartStorage,
  writeStoredCart,
  type StoredCart,
  type StoredCartLine,
} from "@/lib/cart-storage";

export type CartLine = StoredCartLine;
export type { CartEntry };
export type { Toast };

type CartContextValue = {
  lines: CartLine[];
  entries: CartEntry[];
  count: number;
  subtotal: number | null;
  currency: CurrencyCode;
  shownCurrency: CurrencyCode;
  pricing: boolean;
  drawerOpen: boolean;
  toasts: Toast[];
  currencyLocked: boolean;
  clientReady: boolean;
  lineProducts: CatalogRecord[];
  catalogError: string | null;
  retryPricing: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  setCurrency: (currency: CurrencyCode) => void;
  applyCustomerCurrency: (currency: CurrencyCode) => void;
  releaseCustomerCurrency: () => void;
  keepCustomerCurrency: () => void;
  addItem: (productId: string, name: string) => void;
  increment: (productId: string) => void;
  decrement: (productId: string) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

function CartStorageHydrator({ onHydrate }: { onHydrate: (cart: StoredCart) => void }) {
  use(browser("Cart lines and currency are stored in localStorage."));

  useLayoutEffect(() => {
    onHydrate(readStoredCart() ?? EMPTY_CART);
    return subscribeCartStorage(() => {
      onHydrate(readStoredCart() ?? EMPTY_CART);
    });
  }, [onHydrate]);

  return null;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<StoredCart>(EMPTY_CART);
  const [clientReady, setClientReady] = useState(false);
  const { lines, currency } = cart;
  const [currencyLocked, setCurrencyLocked] = useState(false);
  const intendedCurrency = useRef<CurrencyCode>(currency);
  const currencyBeforeCustomer = useRef<CurrencyCode | null>(null);
  const { toasts, showToast } = useCartToasts();
  const { drawerOpen, openDrawer, closeDrawer } = useDrawerChrome();

  const hydrateCart = useCallback((next: StoredCart) => {
    setCart(next);
    setClientReady(true);
  }, []);

  const updateLines = useCallback(
    (update: (current: StoredCartLine[]) => StoredCartLine[]) => {
      setCart((current) => {
        const nextLines = update(current.lines);
        if (nextLines === current.lines) return current;
        const next = { lines: nextLines, currency: current.currency };
        writeStoredCart(next);
        return next;
      });
    },
    [],
  );

  const { lineProducts, catalogError, pricing, shownCurrency, retryPricing } = useCartPricing(
    lines,
    currency,
    clientReady,
    updateLines,
  );

  useEffect(() => {
    intendedCurrency.current = currency;
  }, [currency]);

  const addItem = useCallback(
    (productId: string, name: string) => {
      updateLines((current) => {
        const existing = current.find((line) => line.productId === productId);
        if (!existing) return [...current, { productId, quantity: 1 }];
        return current.map((line) =>
          line.productId === productId ? { ...line, quantity: line.quantity + 1 } : line,
        );
      });
      showToast(`${name} added to cart`);
    },
    [showToast, updateLines],
  );

  const increment = useCallback(
    (productId: string) => {
      updateLines((current) =>
        current.map((line) =>
          line.productId === productId ? { ...line, quantity: line.quantity + 1 } : line,
        ),
      );
    },
    [updateLines],
  );

  const decrement = useCallback(
    (productId: string) => {
      updateLines((current) =>
        current.flatMap((line) => {
          if (line.productId !== productId) return [line];
          if (line.quantity <= 1) return [];
          return [{ ...line, quantity: line.quantity - 1 }];
        }),
      );
    },
    [updateLines],
  );

  const remove = useCallback(
    (productId: string) => {
      updateLines((current) => current.filter((line) => line.productId !== productId));
    },
    [updateLines],
  );

  const clear = useCallback(() => {
    updateLines(() => []);
  }, [updateLines]);

  const setCurrency = useCallback(
    (next: CurrencyCode) => {
      intendedCurrency.current = next;
      setCart((current) => {
        if (current.currency === next) return current;
        const updated = { lines: current.lines, currency: next };
        writeStoredCart(updated);
        return updated;
      });
    },
    [],
  );

  const applyCustomerCurrency = useCallback(
    (next: CurrencyCode) => {
      setCurrencyLocked(true);
      if (currencyBeforeCustomer.current == null) {
        currencyBeforeCustomer.current = intendedCurrency.current;
      }
      if (intendedCurrency.current === next) return;
      showToast(`Currency changed to ${next}.`);
      setCurrency(next);
    },
    [setCurrency, showToast],
  );

  const releaseCustomerCurrency = useCallback(() => {
    const previous = currencyBeforeCustomer.current;
    currencyBeforeCustomer.current = null;
    setCurrencyLocked(false);
    if (previous != null) setCurrency(previous);
  }, [setCurrency]);

  const keepCustomerCurrency = useCallback(() => {
    currencyBeforeCustomer.current = null;
    setCurrencyLocked(false);
  }, []);

  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const entries = useMemo(
    () => buildCartEntries(lines, lineProducts, shownCurrency),
    [lines, lineProducts, shownCurrency],
  );
  const subtotal = entries.every((entry) => entry.amount !== null)
    ? lines.reduce((sum, line) => {
        const price = lineProducts.find((product) => product.id === line.productId)?.unitNetMinor ?? 0;
        return sum + price * line.quantity;
      }, 0) / 100
    : null;

  const value = useMemo(
    () => ({
      lines,
      entries,
      count,
      subtotal,
      currency,
      shownCurrency,
      pricing,
      drawerOpen,
      toasts,
      currencyLocked,
      clientReady,
      lineProducts,
      catalogError,
      retryPricing,
      openDrawer,
      closeDrawer,
      setCurrency,
      applyCustomerCurrency,
      releaseCustomerCurrency,
      keepCustomerCurrency,
      addItem,
      increment,
      decrement,
      remove,
      clear,
    }),
    [
      lines,
      entries,
      count,
      subtotal,
      currency,
      shownCurrency,
      pricing,
      drawerOpen,
      toasts,
      currencyLocked,
      clientReady,
      lineProducts,
      catalogError,
      retryPricing,
      openDrawer,
      closeDrawer,
      setCurrency,
      applyCustomerCurrency,
      releaseCustomerCurrency,
      keepCustomerCurrency,
      addItem,
      increment,
      decrement,
      remove,
      clear,
    ],
  );

  return (
    <CartContext.Provider value={value}>
      <Suspense fallback={null}>
        <CartStorageHydrator onHydrate={hydrateCart} />
      </Suspense>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within CartProvider");
  return context;
}
