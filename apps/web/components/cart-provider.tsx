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
import { usePathname, useRouter } from "next/navigation";
import { useCartPricing } from "@/hooks/use-cart-pricing";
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

export type Toast = {
  id: number;
  message: string;
};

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
  const pathname = usePathname();
  const router = useRouter();
  const [cart, setCart] = useState<StoredCart>(EMPTY_CART);
  const [clientReady, setClientReady] = useState(false);
  const { lines, currency } = cart;
  const [currencyLocked, setCurrencyLocked] = useState(false);
  const intendedCurrency = useRef<CurrencyCode>(currency);
  const currencyBeforeCustomer = useRef<CurrencyCode | null>(null);
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const toastTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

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

  const drawerOpen = pathname === "/cart" || openedAt === pathname;
  const { lineProducts, catalogError, pricing, shownCurrency, retryPricing } = useCartPricing(
    lines,
    currency,
    clientReady,
    updateLines,
  );

  useEffect(() => {
    intendedCurrency.current = currency;
  }, [currency]);

  const openDrawer = useCallback(() => {
    setOpenedAt(pathname);
  }, [pathname]);

  const closeDrawer = useCallback(() => {
    setOpenedAt(null);
    if (pathname === "/cart") router.push("/");
  }, [pathname, router]);

  useEffect(() => {
    if (!drawerOpen) return () => {};
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") closeDrawer();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen, closeDrawer]);

  const dismissToast = useCallback((id: number) => {
    const timer = toastTimers.current.get(id);
    if (timer) clearTimeout(timer);
    toastTimers.current.delete(id);
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string) => {
      toastId.current += 1;
      const id = toastId.current;
      setToasts((current) => [{ id, message }, ...current]);
      toastTimers.current.set(
        id,
        setTimeout(() => dismissToast(id), 3500),
      );
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = toastTimers.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
    };
  }, []);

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
