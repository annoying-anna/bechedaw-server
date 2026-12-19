import { ObjectId } from "mongodb";

export type UserRole = "admin" | "user" | "seller";
export type SellerStatus = "pending" | "approved" | "rejected";

export interface IUser {
  _id?: ObjectId | string;
  name: string;
  email: string;
  emailVerified?: boolean;
  password?: string;
  profileImage?: string;
  image?: string | null;
  phone?: string;
  address?: string;
  role: UserRole;
  sellerStatus?: SellerStatus | null;
  businessName?: string;
  businessDescription?: string;
  isBanned: boolean;
  wishlist: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IAuthUser {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
  sellerStatus?: SellerStatus | null;
  isBanned: boolean;
}
