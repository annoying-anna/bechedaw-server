import { z } from "zod";

export const userRoleSchema = z.enum(["admin", "user", "seller"]);
export const sellerStatusSchema = z.enum(["pending", "approved", "rejected"]);

export const userSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email("Invalid email address"),
  profileImage: z.url().optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
  role: userRoleSchema.default("user"),
  sellerStatus: sellerStatusSchema.nullable().optional(),
  businessName: z.string().trim().max(120).optional(),
  businessDescription: z.string().trim().max(1000).optional(),
  isBanned: z.boolean().default(false),
  wishlist: z.array(z.string()).default([]),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  profileImage: z.url().optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
  businessName: z.string().trim().max(120).optional(),
  businessDescription: z.string().trim().max(1000).optional(),
});

export const updateUserBanSchema = z.object({
  isBanned: z.boolean(),
});

export const updateSellerStatusSchema = z.object({
  sellerStatus: sellerStatusSchema,
});

export const usersValidation = {
  userRoleSchema,
  sellerStatusSchema,
  userSchema,
  updateProfileSchema,
  updateUserBanSchema,
  updateSellerStatusSchema,
};
