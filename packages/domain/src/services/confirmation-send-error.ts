export class ConfirmationSendError extends Error {
  readonly orderId: string;

  constructor(orderId: string, cause?: unknown) {
    super('The confirmation email send threw.');
    this.name = 'ConfirmationSendError';
    this.orderId = orderId;
    if (cause !== undefined) {
      this.cause = cause;
    }
  }
}

export function findConfirmationSendError(error: unknown): ConfirmationSendError | null {
  if (error instanceof ConfirmationSendError) return error;
  if (typeof error !== 'object' || error === null || !('cause' in error)) return null;
  return findConfirmationSendError(error.cause);
}

export function isConfirmationSendError(error: unknown): error is ConfirmationSendError {
  return findConfirmationSendError(error) !== null;
}
