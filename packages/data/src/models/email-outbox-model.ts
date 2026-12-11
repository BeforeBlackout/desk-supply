import type { EmailStatus } from "@prisma/client";

interface EmailOutboxFields {
  id: string;
  orderId: string;
  payload: unknown;
  status: EmailStatus;
  attemptCount: number;
  lastError: string | null;
  sentAt: Date | null;
  claimedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class EmailOutboxModel {
  constructor(fields: EmailOutboxFields) {
    Object.assign(this, fields);
  }
}

export interface EmailOutboxModel extends EmailOutboxFields {}
