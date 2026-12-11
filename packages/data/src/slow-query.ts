export const SLOW_QUERY_MS = 100;

export type SlowQueryEvent = {
  durationMs: number;
  query: string;
};

export function isSlowQuery(durationMs: number, thresholdMs = SLOW_QUERY_MS): boolean {
  return Number.isFinite(durationMs) && durationMs >= thresholdMs;
}

/** Duration and SQL text only. Bound parameters never enter the event. */
export function slowQueryEvent(durationMs: number, query: string): SlowQueryEvent | undefined {
  if (!isSlowQuery(durationMs)) return undefined;
  return { durationMs, query };
}
