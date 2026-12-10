"use server";

import { catalogCategories, type CatalogCategory, type CatalogCurrency, type CatalogPage, type CatalogRecord } from "@/lib/catalog-record";

export type CatalogLoad = ({ ok: true } & CatalogPage) | { ok: false; message: string };

export type CatalogRequest = {
  ids?: string[];
  q?: string;
  order?: "asc" | "desc";
  cursor?: string | null;
};

function isCurrency(value: unknown): value is CatalogCurrency {
  return value === "GBP" || value === "EUR";
}

function isCategory(value: unknown): value is CatalogCategory {
  return typeof value === "string" && catalogCategories.some((category) => category === value);
}

function isRecord(value: unknown): value is CatalogRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<CatalogRecord>;
  return (
    typeof record.id === "string" &&
    typeof record.name === "string" &&
    typeof record.shortDescription === "string" &&
    (record.category === null || isCategory(record.category)) &&
    typeof record.unitNetMinor === "number" &&
    Number.isInteger(record.unitNetMinor) &&
    (record.convertedFrom === null || record.convertedFrom === "GBP" || record.convertedFrom === "EUR")
  );
}

function isCursor(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isCatalog(value: unknown): value is CatalogPage {
  if (!value || typeof value !== "object") return false;
  const body = value as Partial<CatalogPage>;
  return (
    isCurrency(body.currency) &&
    typeof body.total === "number" &&
    Number.isInteger(body.total) &&
    body.total >= 0 &&
    typeof body.limit === "number" &&
    Number.isInteger(body.limit) &&
    body.limit > 0 &&
    isCursor(body.nextCursor) &&
    isCursor(body.previousCursor) &&
    Array.isArray(body.products) &&
    body.products.every(isRecord)
  );
}

export async function loadCatalog(currency: CatalogCurrency, request?: CatalogRequest): Promise<CatalogLoad> {
  const url = new URL("/catalog", process.env.API_URL ?? "http://localhost:3001");
  url.searchParams.set("currency", currency);
  if (request?.ids && request.ids.length > 0) url.searchParams.set("ids", request.ids.join(","));
  const query = request?.q?.trim();
  if (query) url.searchParams.set("q", query.slice(0, 100));
  if (request?.order) url.searchParams.set("order", request.order);
  if (request?.cursor) url.searchParams.set("cursor", request.cursor);
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return { ok: false, message: "Prices are unavailable right now." };
    const body: unknown = await response.json();
    if (!isCatalog(body) || body.currency !== currency) {
      return { ok: false, message: "Prices are unavailable right now." };
    }
    return { ok: true, ...body };
  } catch {
    return { ok: false, message: "Prices are unavailable right now." };
  }
}
