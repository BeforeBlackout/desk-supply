import { Logger } from '@nestjs/common';
import { jobContext } from './job-context.js';

export type TickJob = 'expiry' | 'email' | 'fx' | 'vat';

export type TickOutcome = {
  handled?: number;
  error?: string;
};

export function errorText(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) return error.message;
  return 'Tick failed';
}

export function tickLogFields(
  job: TickJob,
  startedAt: number,
  now: number,
  outcome: TickOutcome,
): { job: TickJob; durationMs: number; handled?: number; error?: string } {
  const fields: { job: TickJob; durationMs: number; handled?: number; error?: string } = {
    job,
    durationMs: Math.max(0, Math.round(now - startedAt)),
  };
  if (outcome.handled !== undefined) fields.handled = outcome.handled;
  if (outcome.error !== undefined) fields.error = outcome.error;
  return fields;
}

export async function runTick(
  logger: Logger,
  job: TickJob,
  work: (outcome: TickOutcome) => Promise<void>,
): Promise<void> {
  const startedAt = performance.now();
  const outcome: TickOutcome = {};
  try {
    await jobContext.run({ job }, () => work(outcome));
  } catch (error) {
    outcome.error = errorText(error);
    throw error;
  } finally {
    logger.log('tick', tickLogFields(job, startedAt, performance.now(), outcome));
  }
}
