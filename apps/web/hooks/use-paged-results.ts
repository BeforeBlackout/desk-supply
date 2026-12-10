'use client';

import { useEffect, useState } from 'react';
import type { ApiResult } from '@/lib/orders-api';

type Page<T> = { rows: T[]; total: number; nextCursor: string | null };
type View<T> = {
  filter: string;
  cursor: string | null;
  attempt: number;
  loading: boolean;
  page: Page<T> | null;
  error: string | null;
};

function firstPage<T>(filter: string): View<T> {
  return { filter, cursor: null, attempt: 0, loading: true, page: null, error: null };
}

export function usePagedResults<T>(
  filter: string,
  load: (cursor: string | null) => Promise<ApiResult<Page<T>>>,
  fallback: string,
) {
  const [stored, setView] = useState(() => firstPage<T>(filter));
  const view = stored.filter === filter ? stored : firstPage<T>(filter);
  if (view !== stored) setView(view);
  const { cursor, attempt, loading } = view;

  useEffect(() => {
    if (!loading) return undefined;
    let active = true;
    void load(cursor)
      .catch(() => ({ ok: false as const, message: fallback }))
      .then((result) => {
        if (!active) return;
        setView((current) => {
          if (current.filter !== filter || current.attempt !== attempt) return current;
          if (!result.ok) return { ...current, loading: false, error: result.message };
          return {
            ...current,
            loading: false,
            page: {
              ...result.value,
              rows: [...(cursor ? current.page?.rows ?? [] : []), ...result.value.rows],
            },
          };
        });
      });
    return () => { active = false; };
  }, [filter, cursor, attempt, loading, load, fallback]);

  function next() {
    setView((current) => {
      if (current.filter !== filter || current.loading) return current;
      const nextCursor = current.error ? current.cursor : current.page?.nextCursor;
      if (!current.error && !nextCursor) return current;
      return {
        ...current,
        cursor: nextCursor ?? null,
        attempt: current.attempt + 1,
        loading: true,
        error: null,
      };
    });
  }

  return { page: view.page, error: view.error, loading: view.loading, next };
}
