"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { CurrencyCode } from "@/lib/catalog";
import type { CatalogRecord } from "@/lib/catalog-record";
import {
  getCartSnapshot,
  getServerCartSnapshot,
  subscribeCart,
  updateCartCurrency,
  updateCartLines,
  type StoredCartLine,
} from "@/lib/cart-storage";
import { loadCatalog } from "@/lib/load-catalog";

export type CartLine = StoredCartLine;

export type Toast = {
  id: number;
  message: string;
};

type CartContextValue = {
  lines: CartLine[];
  count: number;
  subtotal: number;
  currency: CurrencyCode;
  shownCurrency: CurrencyCode;
  pricing: boolean;
  drawerOpen: boolean;
  toasts: Toast[];
  currencyLocked: boolean;
  lineProducts: CatalogRecord[];
  catalogError: string | null;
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

type PricedLines = {
  key: string;
  products: CatalogRecord[];
  error: string | null;
  shownCurrency: CurrencyCode;
};

const CartContext = createContext<CartContextValue | null>(null);
const NO_PRODUCTS: CatalogRecord[] = [];

function subscribeToClient() {
  return () => {};
}

function getClientReady() {
  return true;
}

function getServerReady() {
  return false;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const cart = useSyncExternalStore(subscribeCart, getCartSnapshot, getServerCartSnapshot);
  const clientReady = useSyncExternalStore(subscribeToClient, getClientReady, getServerReady);
  const { lines, currency } = cart;
  const [priceState, setPriceState] = useState<PricedLines | null>(null);
  const [currencyLocked, setCurrencyLocked] = useState(false);
  const intendedCurrency = useRef<CurrencyCode>(currency);
  const currencyBeforeCustomer = useRef<CurrencyCode | null>(null);
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const toastTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const drawerOpen = pathname === "/cart" || openedAt === pathname;

  const lineIds = useMemo(
    () => [...new Set(lines.map((line) => line.productId))].sort(),
    [lines],
  );
  const lineIdKey = lineIds.join(",");
  const requestKey = clientReady ? `${currency}:${lineIdKey}` : null;
  const emptyCart = clientReady && lineIdKey.length === 0;
  const pricesMatch = priceState != null && priceState.key === requestKey;
  const pricing = requestKey != null && !emptyCart && !pricesMatch;
  const lineProducts = emptyCart || priceState == null ? NO_PRODUCTS : priceState.products;
  const catalogError = priceState != null && priceState.key === requestKey ? priceState.error : null;
  const shownCurrency = emptyCart ? currency : (priceState?.shownCurrency ?? currency);

  useEffect(() => {
    if (!clientReady || lineIdKey.length === 0) return () => {};
    let cancelled = false;
    const requestedIds = lineIdKey.split(",");
    const key = `${currency}:${lineIdKey}`;
    void loadCatalog(currency, { ids: requestedIds })
      .then((priced) => {
        if (cancelled) return;
        if (!priced.ok) {
          setPriceState((current) => ({
            key,
            products: current?.products ?? [],
            error: "Prices are unavailable right now.",
            shownCurrency: current?.shownCurrency ?? currency,
          }));
          return;
        }
        setPriceState({
          key,
          products: priced.products,
          error: null,
          shownCurrency: currency,
        });
        const requested = new Set(requestedIds);
        const returned = new Set(priced.products.map((product) => product.id));
        updateCartLines((current) => {
          const next = current.filter(
            (line) => !requested.has(line.productId) || returned.has(line.productId),
          );
          return next.length === current.length ? current : next;
        });
      })
      .catch(() => {
        if (cancelled) return;
        setPriceState((current) => ({
          key,
          products: current?.products ?? [],
          error: "Prices are unavailable right now.",
          shownCurrency: current?.shownCurrency ?? currency,
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [clientReady, currency, lineIdKey]);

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
      updateCartLines((current) => {
        const existing = current.find((line) => line.productId === productId);
        if (!existing) return [...current, { productId, quantity: 1 }];
        return current.map((line) =>
          line.productId === productId ? { ...line, quantity: line.quantity + 1 } : line,
        );
      });
      showToast(`${name} added to cart`);
    },
    [showToast],
  );

  const increment = useCallback((productId: string) => {
    updateCartLines((current) =>
      current.map((line) =>
        line.productId === productId ? { ...line, quantity: line.quantity + 1 } : line,
      ),
    );
  }, []);

  const decrement = useCallback((productId: string) => {
    updateCartLines((current) =>
      current.flatMap((line) => {
        if (line.productId !== productId) return [line];
        if (line.quantity <= 1) return [];
        return [{ ...line, quantity: line.quantity - 1 }];
      }),
    );
  }, []);

  const remove = useCallback((productId: string) => {
    updateCartLines((current) => current.filter((line) => line.productId !== productId));
  }, []);

  const clear = useCallback(() => {
    updateCartLines(() => []);
  }, []);

  const setCurrency = useCallback((next: CurrencyCode) => {
    intendedCurrency.current = next;
    updateCartCurrency(next);
  }, []);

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
  const subtotal = lines.reduce((sum, line) => {
    const product = lineProducts.find((item) => item.id === line.productId);
    if (!product) return sum;
    return sum + (product.unitNetMinor * line.quantity) / 100;
  }, 0);

  const value = useMemo(
    () => ({
      lines,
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

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within CartProvider");
  return context;
}
