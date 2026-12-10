import type { DeliveryCountryCode, OrderCurrencyCode } from './rates.js';

export type ConfirmationLine = {
  productName: string;
  quantity: number;
  lineTotalMinor: number;
};

export type ConfirmationPayload = {
  orderId: string;
  customerEmail: string;
  customerName: string;
  currency: OrderCurrencyCode;
  deliveryCountry: DeliveryCountryCode;
  discountTotalMinor: number;
  vatTotalMinor: number;
  totalPayableMinor: number;
  lines: ConfirmationLine[];
};

export type MailerResult = { ok: true } | { ok: false; message: string };

export type Mailer = {
  send(input: {
    orderId: string;
    attemptCount: number;
    payload: ConfirmationPayload;
  }): Promise<MailerResult>;
};
