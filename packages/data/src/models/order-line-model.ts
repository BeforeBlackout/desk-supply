import type { ProductCategory } from "@prisma/client";

export class OrderLineModel {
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

  constructor(fields: {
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
  }) {
    this.id = fields.id;
    this.orderId = fields.orderId;
    this.position = fields.position;
    this.productId = fields.productId;
    this.productName = fields.productName;
    this.category = fields.category;
    this.quantity = fields.quantity;
    this.unitNetMinor = fields.unitNetMinor;
    this.discountMinor = fields.discountMinor;
    this.vatMinor = fields.vatMinor;
    this.lineTotalMinor = fields.lineTotalMinor;
    this.converted = fields.converted;
  }
}
