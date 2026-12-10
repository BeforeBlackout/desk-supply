import type { PaymentOutcome } from "@prisma/client";

interface PaymentAttemptFields {
  id: string;
  orderId: string;
  outcome: PaymentOutcome;
  createdAt: Date;
}

export class PaymentAttemptModel {
  constructor(fields: PaymentAttemptFields) {
    Object.assign(this, fields);
  }
}

export interface PaymentAttemptModel extends PaymentAttemptFields {}
