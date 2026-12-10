"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

export function useDrawerChrome() {
  const pathname = usePathname();
  const router = useRouter();
  const [openedAt, setOpenedAt] = useState<string | null>(null);

  if (openedAt != null && openedAt !== pathname) {
    setOpenedAt(null);
  }

  const drawerOpen = pathname === "/cart" || openedAt === pathname;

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

  return { drawerOpen, openDrawer, closeDrawer };
}
