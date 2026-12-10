"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { CurrencyCode } from "@/lib/catalog";
import type { CatalogRecord } from "@/lib/catalog-record";
import { loadCatalog } from "@/lib/load-catalog";
import { readStoredCart, writeStoredCart } from "@/lib/cart-storage";

export type CartLine = {
  productId: string;
  quantity: number;
};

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

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [currency, setCurrencyState] = useState<CurrencyCode>("GBP");
  const [shownCurrency, setShownCurrency] = useState<CurrencyCode>("GBP");
  const [storageReady, setStorageReady] = useState(false);
  const [pricing, setPricing] = useState(true);
  const [lineProducts, setLineProducts] = useState<CatalogRecord[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [currencyLocked, setCurrencyLocked] = useState(false);
  const intendedCurrency = useRef<CurrencyCode>("GBP");
  const currencyBeforeCustomer = useRef<CurrencyCode | null>(null);
  const [forcedOpen, setForcedOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const toastTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const drawerOpen = pathname === "/cart" || forcedOpen;

  useLayoutEffect(() => {
    const stored = readStoredCart();
    if (stored) {
      setLines(stored.lines);
      setCurrencyState(stored.currency);
      setShownCurrency(stored.currency);
      intendedCurrency.current = stored.currency;
    }
    setStorageReady(true);
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    writeStoredCart({ lines, currency });
  }, [storageReady, lines, currency]);

  const lineIds = useMemo(
    () => [...new Set(lines.map((line) => line.productId))].sort(),
    [lines],
  );
  const lineIdKey = lineIds.join(",");

  useEffect(() => {
    if (!storageReady) return () => {};
    let cancelled = false;
    setPricing(true);
    setCatalogError(null);
    const requestedIds = lineIdKey.length > 0 ? lineIdKey.split(",") : [];
    if (requestedIds.length === 0) {
      setLineProducts([]);
      setCatalogError(null);
      setShownCurrency(currency);
      setPricing(false);
      return () => {};
    }
    const requested = new Set(requestedIds);
    void loadCatalog(currency, { ids: requestedIds }).then((priced) => {
      if (cancelled) return;
      if (!priced.ok) {
        setCatalogError("Prices are unavailable right now.");
        setPricing(false);
        return;
      }
      setLineProducts(priced.products);
      setShownCurrency(currency);
      setPricing(false);
      const returned = new Set(priced.products.map((product) => product.id));
      setLines((current) => {
        const next = current.filter((line) => !requested.has(line.productId) || returned.has(line.productId));
        return next.length === current.length ? current : next;
      });
    }).catch(() => {
      if (cancelled) return;
      setCatalogError("Prices are unavailable right now.");
      setPricing(false);
    });
    return () => {
      cancelled = true;
    };
  }, [storageReady, currency, lineIdKey]);

  useEffect(() => {
    if (pathname !== "") setForcedOpen(false);
  }, [pathname]);

  const openDrawer = useCallback(() => {
    setForcedOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    setForcedOpen(false);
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
      setLines((current) => {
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
    setLines((current) =>
      current.map((line) =>
        line.productId === productId ? { ...line, quantity: line.quantity + 1 } : line,
      ),
    );
  }, []);

  const decrement = useCallback((productId: string) => {
    setLines((current) =>
      current.flatMap((line) => {
        if (line.productId !== productId) return [line];
        if (line.quantity <= 1) return [];
        return [{ ...line, quantity: line.quantity - 1 }];
      }),
    );
  }, []);

  const remove = useCallback((productId: string) => {
    setLines((current) => current.filter((line) => line.productId !== productId));
  }, []);

  const clear = useCallback(() => {
    setLines([]);
  }, []);

  const setCurrency = useCallback((next: CurrencyCode) => {
    intendedCurrency.current = next;
    setCurrencyState(next);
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
