export const PLACE_ATTEMPT_KEY = "desk-supply-place";

export type PlaceLine = {
  productId: string;
  quantity: number;
};

export type PlaceAttempt = {
  signature: string;
  idempotencyKey: string;
  email: string;
  couponCodes: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}

function parseLines(value: unknown): PlaceLine[] | null {
  if (!Array.isArray(value)) return null;
  const lines: PlaceLine[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) return null;
    const { productId, quantity } = entry;
    if (typeof productId !== "string" || productId.length === 0) return null;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) return null;
    lines.push({ productId, quantity });
  }
  return lines;
}

function parseCouponCodes(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const codes: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string" || entry.length === 0) return null;
    codes.push(entry);
  }
  return codes;
}

export function placeSignature(email: string, lines: PlaceLine[], couponCodes: string[]): string {
  return JSON.stringify([email, lines, couponCodes]);
}

export function readPlaceAttempt(): PlaceAttempt | null {
  try {
    const raw = window.sessionStorage.getItem(PLACE_ATTEMPT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const { signature, idempotencyKey, email, couponCodes } = parsed;
    if (typeof signature !== "string" || signature.length === 0) return null;
    if (typeof idempotencyKey !== "string" || idempotencyKey.length === 0) return null;
    if (typeof email !== "string") return null;
    const codes = parseCouponCodes(couponCodes);
    if (!codes) return null;
    return { signature, idempotencyKey, email, couponCodes: codes };
  } catch {
    return null;
  }
}

export function writePlaceAttempt(attempt: PlaceAttempt) {
  try {
    window.sessionStorage.setItem(PLACE_ATTEMPT_KEY, JSON.stringify(attempt));
  } catch {
    // A blocked store leaves the in-memory key for this visit.
  }
}

export function removePlaceAttempt() {
  try {
    window.sessionStorage.removeItem(PLACE_ATTEMPT_KEY);
  } catch {
    // A blocked store cannot drop the record. The in-memory key still resets.
  }
}

export function storedLinesMatch(attempt: PlaceAttempt, lines: PlaceLine[]): boolean {
  try {
    const parsed: unknown = JSON.parse(attempt.signature);
    if (!Array.isArray(parsed) || parsed.length !== 3) return false;
    const stored = parseLines(parsed[1]);
    if (!stored || stored.length !== lines.length) return false;
    return stored.every(
      (line, index) =>
        line.productId === lines[index]?.productId && line.quantity === lines[index]?.quantity,
    );
  } catch {
    return false;
  }
}
