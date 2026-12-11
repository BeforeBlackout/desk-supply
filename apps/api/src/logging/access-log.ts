const REQUEST_ID_PATTERN = /^[\w.-]{1,128}$/;

export function singleHeader(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export function resolveRequestId(incoming: string | undefined, generate: () => string): string {
  if (incoming !== undefined && REQUEST_ID_PATTERN.test(incoming)) return incoming;
  return generate();
}

/** Path only. The query string can carry a customer email. */
export function requestPath(url: string): string {
  const query = url.indexOf('?');
  const path = query === -1 ? url : url.slice(0, query);
  return path.length > 0 ? path : '/';
}

export function accessLogLevel(status: number): 'log' | 'warn' | 'error' {
  if (status >= 500) return 'error';
  if (status >= 400) return 'warn';
  return 'log';
}

export function errorCodeFromBody(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || !('code' in body)) return undefined;
  const code = body.code;
  if (typeof code !== 'string' || code.length === 0) return undefined;
  return code;
}

export function errorCodeFromException(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('getResponse' in error)) return undefined;
  const getResponse = error.getResponse;
  if (typeof getResponse !== 'function') return undefined;
  return errorCodeFromBody(getResponse.call(error));
}
