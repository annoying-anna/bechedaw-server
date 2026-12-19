import { z } from "zod";

export const sellerApplicationStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
]);

export const createSellerApplicationSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, "Business name must be at least 2 characters")
    .max(120),
  businessDescription: z
    .string()
    .trim()
    .min(10, "Business description must be at least 10 characters")
    .max(1000),
  nidOrDocument: z.url("NID or verification document must be a valid URL"),
});

export const reviewSellerApplicationSchema = z.object({
  status: z.enum(["approved", "rejected"]),
});

export const sellerApplicationsValidation = {
  sellerApplicationStatusSchema,
  createSellerApplicationSchema,
  reviewSellerApplicationSchema,
};
