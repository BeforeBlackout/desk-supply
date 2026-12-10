'use client';

import { useSyncExternalStore } from 'react';

// Next can preserve the list component across navigation even after its server cache is invalidated.
let version = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function invalidateOrderListView() {
  version += 1;
  for (const listener of listeners) listener();
}

export function useOrderListVersion() {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}
