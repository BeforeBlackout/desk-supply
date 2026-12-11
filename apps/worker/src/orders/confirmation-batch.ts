import type { ConfirmationClaim, ConfirmationDelivery, MailerResult } from '@e-commerce/domain';

export const CONFIRMATION_BATCH_LIMIT = 100;
export const CONFIRMATION_PENDING_LIMIT = 80;

type SendableClaim = Extract<ConfirmationClaim, { terminal: false }>;

export type ConfirmationBatchResult = {
  handled: number;
  error?: unknown;
};

export type ConfirmationBatchDeps = {
  claim(handled: readonly string[], options: { allowPending: boolean }): Promise<ConfirmationClaim | null>;
  send(input: { orderId: string; attemptCount: number; payload: SendableClaim['payload'] }): Promise<MailerResult>;
  finish(claim: SendableClaim, result: MailerResult): Promise<ConfirmationDelivery>;
  log(message: string, fields?: Record<string, string>): void;
  error(message: unknown, fields?: Record<string, string>): void;
};

function isUniqueConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  if ('code' in error && error.code === 'P2002') return true;
  if ('cause' in error) return isUniqueConflict(error.cause);
  return false;
}

function failureMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) return error.message;
  return 'The confirmation email could not be sent.';
}

export async function runConfirmationBatch(deps: ConfirmationBatchDeps): Promise<ConfirmationBatchResult> {
  const handled: string[] = [];
  let pendingTaken = 0;
  for (let count = 0; count < CONFIRMATION_BATCH_LIMIT; count += 1) {
    const allowPending = pendingTaken < CONFIRMATION_PENDING_LIMIT;
    try {
      const claim = await deps.claim(handled, { allowPending });
      if (!claim) return { handled: handled.length };
      if (claim.terminal) {
        handled.push(claim.orderId);
        pendingTaken += 1;
        deps.log('Confirmation failed', { orderId: claim.orderId });
        continue;
      }
      let result: MailerResult;
      try {
        result = await deps.send({
          orderId: claim.orderId,
          attemptCount: claim.attemptCount - 1,
          payload: claim.payload,
        });
      } catch (error) {
        deps.error('Confirmation send threw', { orderId: claim.orderId });
        result = { ok: false, message: failureMessage(error) };
      }
      const delivery = await deps.finish(claim, result);
      handled.push(claim.orderId);
      if (claim.kind === 'pending') pendingTaken += 1;
      if (delivery.status === 'pending') deps.log('Confirmation pending', { orderId: delivery.orderId });
      else if (delivery.status === 'failed') deps.log('Confirmation failed', { orderId: delivery.orderId });
      else deps.log('Confirmation sent', { orderId: delivery.orderId });
    } catch (error) {
      if (isUniqueConflict(error)) {
        deps.log('Confirmation already queued');
        continue;
      }
      deps.error(error);
      return { handled: handled.length, error };
    }
  }
  deps.log('Confirmation batch reached the per-tick limit.');
  return { handled: handled.length };
}
