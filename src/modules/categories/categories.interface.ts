import { ObjectId } from "mongodb";

export interface ICategory {
  _id?: ObjectId | string;
  name: string;
  description: string;
  image: string;
  isActive: boolean;
  createdAt: Date;
}
