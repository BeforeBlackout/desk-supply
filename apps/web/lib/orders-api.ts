"use server";

import { revalidatePath } from "next/cache";
import { readCustomer, readOrder, readQuote, type ShopCustomer, type ShopOrder, type ShopQuote } from "@/lib/order-record";

export type ApiResult<T> = { ok: true; value: T } | { ok: false; message: string };

type OrderRequest = {
  email: string;
  lines: Array<{ productId: string; quantity: number }>;
  couponCodes: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}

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

export async function placeOrder(input: OrderRequest): Promise<ApiResult<ShopOrder>> {
  const result = await send("/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  if ("message" in result) return { ok: false, message: result.message };
  if (!result.response.ok) return { ok: false, message: failureMessage(result.body, "The order could not be placed.") };
  const order = readOrder(result.body);
  if (!order) return { ok: false, message: "The order could not be placed." };
  return { ok: true, value: order };
}

export async function loadOrders(): Promise<ApiResult<ShopOrder[]>> {
  const result = await send("/orders");
  if ("message" in result) return { ok: false, message: result.message };
  if (!result.response.ok) return { ok: false, message: failureMessage(result.body, "Orders are unavailable right now.") };
  if (!isRecord(result.body)) return { ok: false, message: "Orders are unavailable right now." };
  const ordersValue = result.body.orders;
  if (!Array.isArray(ordersValue)) return { ok: false, message: "Orders are unavailable right now." };
  const orders = ordersValue.map(readOrder);
  if (orders.some((order) => order == null)) return { ok: false, message: "Orders are unavailable right now." };
  return { ok: true, value: orders.filter((order): order is ShopOrder => order != null) };
}

export async function loadOrder(id: string): Promise<ApiResult<ShopOrder>> {
  const result = await send(`/orders/${encodeURIComponent(id)}`);
  if ("message" in result) return { ok: false, message: result.message };
  if (result.response.status === 404) return { ok: false, message: "This order was not found." };
  if (!result.response.ok) return { ok: false, message: failureMessage(result.body, "This order is unavailable right now.") };
  const order = readOrder(result.body);
  if (!order) return { ok: false, message: "This order is unavailable right now." };
  return { ok: true, value: order };
}

export async function payOrder(id: string, outcome: "success" | "failure"): Promise<ApiResult<ShopOrder>> {
  const result = await send(`/orders/${encodeURIComponent(id)}/payments`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ outcome }),
  });
  if ("message" in result) return { ok: false, message: result.message };
  if (!result.response.ok) return { ok: false, message: failureMessage(result.body, "The payment could not be recorded.") };
  const order = readOrder(result.body);
  if (!order) return { ok: false, message: "The payment could not be recorded." };
  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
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
  revalidatePath("/orders");
  revalidatePath(`/orders/${id}`);
  return { ok: true, value: order };
}
