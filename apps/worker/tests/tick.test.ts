import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { errorText, runTick, tickLogFields, type TickOutcome } from '../src/logging/tick.js';

describe('tick summary', () => {
  it('includes a handled count for order sweeps and omits it for rate refresh', () => {
    const expiry = tickLogFields('expiry', 0, 25.4, { handled: 0 });
    expect(expiry).toEqual({ job: 'expiry', durationMs: 25, handled: 0 });
    const email = tickLogFields('email', 10, 10, { handled: 2, error: 'down' });
    expect(email).toEqual({ job: 'email', durationMs: 0, handled: 2, error: 'down' });
    const fx = tickLogFields('fx', 0, 200, {});
    expect(fx).toEqual({ job: 'fx', durationMs: 200 });
    expect(fx).not.toHaveProperty('handled');
    expect(tickLogFields('vat', 0, 1, {})).not.toHaveProperty('error');
  });

  it('uses the error message when the tick throws', () => {
    expect(errorText(new Error('FX source is down'))).toBe('FX source is down');
    expect(errorText('nope')).toBe('Tick failed');
  });

  it('logs one summary after an empty tick and after a thrown tick', async () => {
    const logger = new Logger('tick-test');
    const log = vi.spyOn(logger, 'log').mockImplementation(() => undefined);

    await runTick(logger, 'expiry', async (outcome: TickOutcome) => {
      outcome.handled = 0;
    });
    await expect(
      runTick(logger, 'vat', async () => {
        throw new Error('down');
      }),
    ).rejects.toThrow('down');

    expect(log).toHaveBeenCalledWith('tick', expect.objectContaining({ job: 'expiry', handled: 0 }));
    expect(log).toHaveBeenCalledWith('tick', expect.objectContaining({ job: 'vat', error: 'down' }));
    const vat = log.mock.calls.find((call) => isTickJob(call[1], 'vat'));
    expect(vat?.[1]).not.toHaveProperty('handled');
  });
});

function isTickJob(value: unknown, job: string): boolean {
  return typeof value === 'object' && value !== null && 'job' in value && value.job === job;
}
