export const SIMULATED_CALL_MS = 200;

export type RateMode = 'ok' | '429' | 'down';

export function resolveMode(mode: RateMode | undefined, envName: string): RateMode {
  const value = mode ?? process.env[envName] ?? 'ok';
  if (value !== 'ok' && value !== '429' && value !== 'down') {
    throw new Error(`Unknown ${envName} value: ${value}`);
  }
  return value;
}

export function waitForRoundTrip(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, SIMULATED_CALL_MS);
  });
}
