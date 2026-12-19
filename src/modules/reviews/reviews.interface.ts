import { ObjectId } from "mongodb";

export interface IReview {
  _id?: ObjectId | string;
  orderId: ObjectId | string;
  reviewerId: ObjectId | string;
  sellerId: ObjectId | string;
  listingId: ObjectId | string;
  rating: number;
  comment: string;
  createdAt: Date;
}
