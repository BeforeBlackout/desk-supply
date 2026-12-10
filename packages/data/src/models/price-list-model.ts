export class PriceListModel {
  productId: string;
  gbpMinor: number | null;
  eurMinor: number | null;

  constructor(fields: {
    productId: string;
    gbpMinor: number | null;
    eurMinor: number | null;
  }) {
    this.productId = fields.productId;
    this.gbpMinor = fields.gbpMinor;
    this.eurMinor = fields.eurMinor;
  }
}
