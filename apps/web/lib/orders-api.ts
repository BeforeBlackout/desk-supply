"use server";

import { io, revalidatePath, updateTag } from "next/cache";
import { ORDERS_TAG, orderTag } from "@/lib/order-cache-life";
import { readCachedOrder, readCachedOrders, readOrderFromApi, type OrderReadResult } from "@/lib/order-read-cache";
import { readCustomer, readOrder, readQuote, type ShopCustomer, type ShopOrder, type ShopQuote } from "@/lib/order-record";

export type ApiResult<T> = { ok: true; value: T } | { ok: false; message: string };

type OrderRequest = {
  email: string;
  lines: Array<{ productId: string; quantity: number }>;
  couponCodes: string[];
};

export type OrderListQuery = {
  q?: string;
  range?: "all" | "30d" | "6m";
  cursor?: string | null;
};

export type OrderListPage = {
  orders: ShopOrder[];
  total: number;
  nextCursor: string | null;
};

function apiUrl(path: string) {
  return new URL(path, process.env.API_URL ?? "http://localhost:3001");
}

async function readBody(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

function failureMessage(body: unknown, fallback: string) {
  if (body && typeof body === "object" && "message" in body) {
    const message = (body as { message?: unknown }).message;
    if (typeof message === "string") return message;
    if (Array.isArray(message) && message.every((item) => typeof item === "string")) return message.join(" ");
  }
  return fallback;
}

async function send(path: string, init?: RequestInit): Promise<{ response: Response; body: unknown } | { message: string }> {
  try {
    const response = await fetch(apiUrl(path), { ...init, cache: "no-store" });
    return { response, body: await readBody(response) };
  } catch {
    return { message: "The order service is unavailable right now." };
  }
}

function refreshOrderReads(id: string) {
  updateTag(ORDERS_TAG);
  updateTag(orderTag(id));
  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
}

export async function lookupCustomer(email: string): Promise<ApiResult<ShopCustomer>> {
  const url = apiUrl("/customers");
  url.searchParams.set("email", email);
  const result = await send(`${url.pathname}${url.search}`);
  if ("message" in result) return { ok: false, message: result.message };
  if (!result.response.ok) return { ok: false, message: failureMessage(result.body, "The email could not be matched.") };
  const customer = readCustomer(result.body);
  if (!customer) return { ok: false, message: "The email could not be matched." };
  return { ok: true, value: customer };
}

export async function quoteOrder(input: OrderRequest): Promise<ApiResult<ShopQuote>> {
  const result = await send("/orders/quote", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  if ("message" in result) return { ok: false, message: result.message };
  if (!result.response.ok) return { ok: false, message: failureMessage(result.body, "The total could not be calculated.") };
  const quote = readQuote(result.body);
  if (!quote) return { ok: false, message: "The total could not be calculated." };
  return { ok: true, value: quote };
}

export async function placeOrder(input: OrderRequest & { idempotencyKey: string }): Promise<ApiResult<ShopOrder>> {
  const { idempotencyKey, ...body } = input;
  const result = await send("/orders", {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
    body: JSON.stringify(body),
  });
  if ("message" in result) return { ok: false, message: result.message };
  if (!result.response.ok) return { ok: false, message: failureMessage(result.body, "The order could not be placed.") };
  const order = readOrder(result.body);
  if (!order) return { ok: false, message: "The order could not be placed." };
  refreshOrderReads(order.id);
  return { ok: true, value: order };
}

export async function loadOrders(query: OrderListQuery = {}): Promise<ApiResult<OrderListPage>> {
  return readCachedOrders({
    q: query.q ?? "",
    range: query.range ?? "all",
    cursor: query.cursor ?? "",
  });
}

export async function loadOrder(id: string, fresh = false): Promise<OrderReadResult> {
  if (fresh) return readOrderFromApi(id);
  const result = await readCachedOrder(id);
  if (result.ok && result.value.actions.includes("pay")) {
    await io();
    if (Date.parse(result.value.expiresAt) <= Date.now()) return readOrderFromApi(id);
  }
  return result;
}

export async function payOrder(id: string, outcome: "success" | "failure"): Promise<ApiResult<ShopOrder>> {
  const result = await send(`/orders/${encodeURIComponent(id)}/payments`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ outcome }),
  });
  // A conflict means our reads were stale. An ambiguous response may follow a commit.
  if ("message" in result) {
    refreshOrderReads(id);
    return { ok: false, message: result.message };
  }
  if (result.response.status === 409 || result.response.status === 404 || result.response.status >= 500) {
    refreshOrderReads(id);
  }
  if (!result.response.ok) return { ok: false, message: failureMessage(result.body, "The payment could not be recorded.") };
  const order = readOrder(result.body);
  refreshOrderReads(id);
  if (!order) return { ok: false, message: "The payment could not be recorded." };
  return { ok: true, value: order };
}

export async function refundOrder(id: string): Promise<ApiResult<ShopOrder>> {
  const result = await send(`/orders/${encodeURIComponent(id)}/refund`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  if ("message" in result) return { ok: false, message: result.message };
  if (!result.response.ok) return { ok: false, message: failureMessage(result.body, "This order cannot be refunded.") };
  const order = readOrder(result.body);
  if (!order) return { ok: false, message: "This order cannot be refunded." };
  refreshOrderReads(id);
  return { ok: true, value: order };
}
