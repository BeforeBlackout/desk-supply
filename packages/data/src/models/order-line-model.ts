import type { ProductCategory } from "@prisma/client";

interface OrderLineFields {
  id: string;
  orderId: string;
  position: number;
  productId: string;
  productName: string;
  category: ProductCategory | null;
  quantity: number;
  unitNetMinor: number;
  discountMinor: number;
  vatMinor: number;
  lineTotalMinor: number;
  converted: boolean;
}

export class OrderLineModel {
  constructor(fields: OrderLineFields) {
    Object.assign(this, fields);
  }
}

export interface OrderLineModel extends OrderLineFields {}
