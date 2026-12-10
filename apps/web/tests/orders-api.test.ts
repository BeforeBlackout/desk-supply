import { cacheLife, cacheTag, io, revalidatePath, updateTag } from "next/cache";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ORDERS_TAG, orderMissLife, orderOpenLife, orderSettledLife, orderTag } from "@/lib/order-cache-life";
import { loadOrder, loadOrders, payOrder, placeOrder } from "@/lib/orders-api";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn<typeof revalidatePath>(),
  updateTag: vi.fn<typeof updateTag>(),
  cacheTag: vi.fn<typeof cacheTag>(),
  cacheLife: vi.fn<typeof cacheLife>(),
  io: vi.fn<typeof io>().mockResolvedValue(undefined),
}));

const order = {
  id: "ord-1",
  customerEmail: "ada@example.com",
  customerName: "GB shopper",
  status: "awaiting_payment",
  paymentStatus: "pending",
  currency: "GBP",
  deliveryCountry: "GB",
  fxRate: null,
  vatRatePercent: 20,
  coupons: [],
  discountTotalMinor: 0,
  vatTotalMinor: 960,
  totalPayableMinor: 5760,
  createdAt: "2026-06-01T12:00:00.000Z",
  expiresAt: "2026-06-01T12:10:00.000Z",
  lines: [
    {
      position: 0,
      productId: "keyboard",
      productName: "Compact keyboard",
      category: "electronics",
      quantity: 1,
      unitNetMinor: 4800,
      discountMinor: 0,
      vatMinor: 960,
      lineTotalMinor: 5760,
      converted: false,
    },
  ],
  actions: ["pay"],
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(cacheLife).mockClear();
  vi.mocked(cacheTag).mockClear();
  vi.mocked(updateTag).mockClear();
  vi.mocked(revalidatePath).mockClear();
});

describe("placeOrder", () => {
  it("sends the idempotency key as a header and leaves it out of the body", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(order, 201));
    vi.stubGlobal("fetch", fetchMock);

    const result = await placeOrder({
      email: "ada@example.com",
      lines: [{ productId: "keyboard", quantity: 1 }],
      couponCodes: ["FURN10"],
      idempotencyKey: "place-key",
    });

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toEqual(new URL("http://localhost:3001/orders"));
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("idempotency-key")).toBe("place-key");
    expect(init?.body).toBe(JSON.stringify({
      email: "ada@example.com",
      lines: [{ productId: "keyboard", quantity: 1 }],
      couponCodes: ["FURN10"],
    }));
    expect(updateTag).toHaveBeenCalledWith(ORDERS_TAG);
    expect(updateTag).toHaveBeenCalledWith(orderTag("ord-1"));
  });
});

describe("loadOrders", () => {
  it("sends the search, the date range, and the cursor, and reads the page", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({ orders: [order], total: 21, limit: 20, nextCursor: "next-page", previousCursor: null }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await loadOrders({ q: "ord-1", range: "30d", cursor: "page-2" });

    expect(result).toEqual({ ok: true, value: { orders: [order], total: 21, nextCursor: "next-page" } });
    const [url] = fetchMock.mock.calls[0];
    expect(url).toEqual(new URL("http://localhost:3001/orders?q=ord-1&range=30d&cursor=page-2"));
    expect(cacheLife).toHaveBeenCalledWith(orderOpenLife);
    expect(cacheTag).toHaveBeenCalledWith(ORDERS_TAG);
  });

  it("omits an empty search and the all range", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({ orders: [], total: 0, limit: 20, nextCursor: null, previousCursor: null }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await loadOrders({ q: "", range: "all" });

    expect(result.ok).toBe(true);
    const [url] = fetchMock.mock.calls[0];
    expect(url).toEqual(new URL("http://localhost:3001/orders"));
  });
});

describe("loadOrder", () => {
  it("uses the long lifetime for a confirmed order", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ ...order, status: "confirmed", paymentStatus: "paid", actions: ["refund"] })),
    );

    const result = await loadOrder("ord-1");

    expect(result.ok).toBe(true);
    expect(cacheLife).toHaveBeenCalledWith(orderSettledLife);
    expect(cacheTag).toHaveBeenCalledWith(orderTag("ord-1"));
  });

  it("does not keep a failed read", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ message: "nope" }, 500)));

    const result = await loadOrder("ord-1");

    expect(result).toEqual({ ok: false, kind: "unavailable", message: "nope" });
    expect(cacheLife).toHaveBeenCalledWith(orderMissLife);
    expect(cacheTag).not.toHaveBeenCalled();
  });

  it("distinguishes upstream 404 from invalid successful responses", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({}, 404))
      .mockResolvedValueOnce(jsonResponse({ ...order, expiresAt: "invalid" }))
      .mockResolvedValueOnce(jsonResponse(order));
    vi.stubGlobal("fetch", fetchMock);

    await expect(loadOrder("ord-1")).resolves.toMatchObject({ ok: false, kind: "not_found" });
    await expect(loadOrder("ord-1")).resolves.toMatchObject({ ok: false, kind: "unavailable" });
    await expect(loadOrder("ord-1", true)).resolves.toEqual({ ok: true, value: order });
    expect(cacheTag).not.toHaveBeenCalled();
  });
});

it("invalidates both cached reads on a payment conflict; a fresh read is only a GET", async () => {
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(jsonResponse({ code: "payment_not_allowed", message: "No longer payable" }, 409))
    .mockResolvedValueOnce(jsonResponse({ ...order, status: "confirmed", paymentStatus: "paid", actions: ["refund"] }));
  vi.stubGlobal("fetch", fetchMock);

  await expect(payOrder("ord-1", "failure")).resolves.toEqual({ ok: false, message: "No longer payable" });
  expect(updateTag).toHaveBeenCalledWith(ORDERS_TAG);
  expect(updateTag).toHaveBeenCalledWith(orderTag("ord-1"));
  expect(revalidatePath).toHaveBeenCalledWith("/orders/ord-1");
  await expect(loadOrder("ord-1", true)).resolves.toMatchObject({ value: { paymentStatus: "paid" } });
  expect(fetchMock.mock.calls.map(([, options]) => options?.method ?? "GET")).toEqual(["POST", "GET"]);
});
