'use client';

import { useEffect, useState } from 'react';
import { loadOrder } from '@/lib/orders-api';
import type { ShopOrder } from '@/lib/order-record';

const withoutPay = (order: ShopOrder): ShopOrder => ({
  ...order,
  actions: order.actions.filter((action) => action !== 'pay'),
});

export function useOrderDeadlines(orders: ShopOrder[]) {
  const [updates, setUpdates] = useState(() => new Map<ShopOrder, ShopOrder>());

  useEffect(() => {
    let active = true;
    const timers: number[] = [];

    function update(source: ShopOrder, fresh?: ShopOrder) {
      if (!active) return;
      setUpdates((previous) => {
        if (!fresh && previous.has(source)) return previous;
        const next = new Map(orders.flatMap((item) => {
          const value = previous.get(item);
          return value ? [[item, value] as const] : [];
        }));
        next.set(source, withoutPay(fresh ?? source));
        return next;
      });
    }

    for (const order of orders) {
      if (!order.actions.includes('pay')) continue;
      const deadline = Date.parse(order.expiresAt);
      timers.push(window.setTimeout(() => {
        update(order);
        void loadOrder(order.id, true)
          .then((result) => {
            if (result.ok) update(order, result.value);
          })
          .catch(() => {
            // The local deadline still closes the action if the refresh fails.
          });
      }, Math.max(0, deadline - Date.now())));
    }

    return () => {
      active = false;
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [orders]);

  return orders.map((order) => updates.get(order) ?? order);
}
