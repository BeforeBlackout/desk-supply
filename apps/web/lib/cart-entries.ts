import { artFor, formatPrice, type CurrencyCode } from "@/lib/catalog";
import type { CatalogRecord } from "@/lib/catalog-record";
import type { StoredCartLine } from "@/lib/cart-storage";

export type CartEntry = {
  id: string;
  name: string;
  quantity: number;
  amount: string | null;
  art: ReturnType<typeof artFor>;
};

export function buildCartEntries(
  lines: StoredCartLine[],
  products: CatalogRecord[],
  currency: CurrencyCode,
): CartEntry[] {
  return lines.map((line) => {
    const product = products.find((item) => item.id === line.productId);
    if (!product) {
      return {
        id: line.productId,
        name: "This product is unavailable.",
        quantity: line.quantity,
        amount: null,
        art: artFor(line.productId),
      };
    }
    return {
      id: product.id,
      name: product.name,
      quantity: line.quantity,
      amount: formatPrice((product.unitNetMinor * line.quantity) / 100, currency),
      art: artFor(product.id),
    };
  });
}
