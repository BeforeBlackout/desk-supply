export type CouponFit = "match" | "none" | "loading";

export function couponFit(
  category: string | null,
  lines: { productId: string }[],
  products: { id: string; category: string | null }[],
): CouponFit {
  if (lines.length === 0) return "none";
  if (category == null) return "match";
  let missing = false;
  for (const line of lines) {
    const product = products.find((item) => item.id === line.productId);
    if (!product) {
      missing = true;
      continue;
    }
    if (product.category === category) return "match";
  }
  return missing ? "loading" : "none";
}

export function droppedCouponMessage(codes: string[]) {
  if (codes.length === 1) return `${codes[0]} doesn't apply to any item in this order.`;
  if (codes.length === 2) {
    return `${codes[0]} and ${codes[1]} don't apply to any item in this order.`;
  }
  const last = codes[codes.length - 1];
  return `${codes.slice(0, -1).join(", ")}, and ${last} don't apply to any item in this order.`;
}
