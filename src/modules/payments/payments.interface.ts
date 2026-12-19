import { ObjectId } from "mongodb";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export interface IPayment {
  _id?: ObjectId | string;
  orderId: ObjectId | string;
  transactionId: string;
  amount: number;
  method: string;
  status: PaymentStatus;
  gatewayResponse?: Record<string, unknown>;
  createdAt: Date;
}
