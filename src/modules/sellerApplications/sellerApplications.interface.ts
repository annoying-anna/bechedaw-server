import { ObjectId } from "mongodb";

export type SellerApplicationStatus = "pending" | "approved" | "rejected";

export interface ISellerApplication {
  _id?: ObjectId | string;
  userId: ObjectId | string;
  businessName: string;
  businessDescription: string;
  nidOrDocument: string;
  status: SellerApplicationStatus;
  reviewedBy?: ObjectId | string | null;
  reviewedAt?: Date | null;
  createdAt: Date;
}
