import type { EmailStatus } from "@prisma/client";

export class EmailOutboxModel {
  id: string;
  orderId: string;
  payload: unknown;
  status: EmailStatus;
  attemptCount: number;
  lastError: string | null;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;

  constructor(fields: {
    id: string;
    orderId: string;
    payload: unknown;
    status: EmailStatus;
    attemptCount: number;
    lastError: string | null;
    sentAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    this.id = fields.id;
    this.orderId = fields.orderId;
    this.payload = fields.payload;
    this.status = fields.status;
    this.attemptCount = fields.attemptCount;
    this.lastError = fields.lastError;
    this.sentAt = fields.sentAt;
    this.createdAt = fields.createdAt;
    this.updatedAt = fields.updatedAt;
  }
}
