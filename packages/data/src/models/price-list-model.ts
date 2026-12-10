interface PriceListFields {
  productId: string;
  gbpMinor: number | null;
  eurMinor: number | null;
}

export class PriceListModel {
  constructor(fields: PriceListFields) {
    Object.assign(this, fields);
  }
}

export interface PriceListModel extends PriceListFields {}
