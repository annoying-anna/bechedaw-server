import { ObjectId } from "mongodb";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export type OrderPaymentStatus = "unpaid" | "paid" | "failed" | "refunded";

export interface IOrder {
  _id?: ObjectId | string;
  buyerId: ObjectId | string;
  sellerId: ObjectId | string;
  listingId: ObjectId | string;
  amount: number;
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  shippingAddress: string;
  createdAt: Date;
  updatedAt: Date;
}
