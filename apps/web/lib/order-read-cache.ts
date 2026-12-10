import { readOrder, type ShopOrder } from "@/lib/order-record";

export type CachedResult<T> = { ok: true; value: T } | { ok: false; message: string };
export type OrderReadResult = { ok: true; value: ShopOrder } | {
  ok: false;
  kind: "not_found" | "unavailable";
  message: string;
};

export type CachedOrderPage = {
  orders: ShopOrder[];
  total: number;
  nextCursor: string | null;
};

export type CachedOrderQuery = {
  q: string;
  range: "all" | "30d" | "6m";
  cursor: string;
};

function apiUrl(path: string) {
  return new URL(path, process.env.API_URL ?? "http://localhost:3001");
}

function failureMessage(body: unknown, fallback: string) {
  if (body && typeof body === "object" && "message" in body) {
    const message = (body as { message?: unknown }).message;
    if (typeof message === "string") return message;
    if (Array.isArray(message) && message.every((item) => typeof item === "string")) return message.join(" ");
  }
  return fallback;
}

function isPage(value: unknown): value is { orders: unknown[]; total: number; nextCursor: string | null } {
  if (!value || typeof value !== "object") return false;
  const body = value as { orders?: unknown; total?: unknown; nextCursor?: unknown };
  return (
    Array.isArray(body.orders) &&
    typeof body.total === "number" &&
    (body.nextCursor === null || typeof body.nextCursor === "string")
  );
}

async function readApi(path: string): Promise<{ response: Response; body: unknown } | { message: string }> {
  try {
    const response = await fetch(apiUrl(path), { cache: "no-store" });
    return { response, body: await response.json().catch(() => null) };
  } catch {
    return { message: "The order service is unavailable right now." };
  }
}

export async function readOrderFromApi(id: string): Promise<OrderReadResult> {
  const result = await readApi(`/orders/${encodeURIComponent(id)}`);
  if ("message" in result) {
    return { ok: false, kind: "unavailable", message: result.message };
  }
  if (result.response.status === 404) {
    return { ok: false, kind: "not_found", message: "This order was not found." };
  }
  if (!result.response.ok) {
    return { ok: false, kind: "unavailable", message: failureMessage(result.body, "This order is unavailable right now.") };
  }
  const order = readOrder(result.body);
  if (!order || order.id !== id) {
    return { ok: false, kind: "unavailable", message: "This order is unavailable right now." };
  }
  return { ok: true, value: order };
}

export async function readOrdersFromApi(query: CachedOrderQuery): Promise<CachedResult<CachedOrderPage>> {
  const url = apiUrl("/orders");
  if (query.q) url.searchParams.set("q", query.q);
  if (query.range !== "all") url.searchParams.set("range", query.range);
  if (query.cursor) url.searchParams.set("cursor", query.cursor);
  const result = await readApi(`${url.pathname}${url.search}`);
  if ("message" in result) {
    return { ok: false, message: result.message };
  }
  if (!result.response.ok || !isPage(result.body)) {
    return { ok: false, message: failureMessage(result.body, "Orders are unavailable right now.") };
  }
  const orders = result.body.orders.map(readOrder);
  if (orders.some((order) => order == null)) {
    return { ok: false, message: "Orders are unavailable right now." };
  }
  return {
    ok: true,
    value: {
      orders: orders.filter((order): order is ShopOrder => order != null),
      total: result.body.total,
      nextCursor: result.body.nextCursor,
    },
  };
}
