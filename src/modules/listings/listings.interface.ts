import { ObjectId } from "mongodb";

export type ListingCondition = "new" | "like-new" | "used" | "refurbished";
export type ListingStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "sold"
  | "active";

export interface IListing {
  _id?: ObjectId | string;
  title: string;
  description: string;
  images: string[];
  price: number;
  categoryId: ObjectId | string;
  condition: ListingCondition;
  location: string;
  sellerId: ObjectId | string;
  status: ListingStatus;
  isFeatured: boolean;
  views: number;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
