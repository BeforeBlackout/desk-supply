import type { PaymentOutcome } from "@prisma/client";

export class PaymentAttemptModel {
  id: string;
  orderId: string;
  outcome: PaymentOutcome;
  createdAt: Date;

  constructor(fields: {
    id: string;
    orderId: string;
    outcome: PaymentOutcome;
    createdAt: Date;
  }) {
    this.id = fields.id;
    this.orderId = fields.orderId;
    this.outcome = fields.outcome;
    this.createdAt = fields.createdAt;
  }
}
