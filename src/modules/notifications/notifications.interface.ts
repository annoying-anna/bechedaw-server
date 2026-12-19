import { ObjectId } from "mongodb";

export type NotificationType =
  | "listing_approved"
  | "listing_rejected"
  | "seller_approved"
  | "seller_rejected"
  | "order_placed"
  | "payment_success"
  | "order_status"
  | "system";

export interface INotification {
  _id?: ObjectId | string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  createdAt: Date;
}
