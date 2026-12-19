import { z } from "zod";

export const orderStatusSchema = z.enum([
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
]);

export const orderPaymentStatusSchema = z.enum([
  "unpaid",
  "paid",
  "failed",
  "refunded",
]);

export const createOrderSchema = z.object({
  listingId: z.string().trim().min(1, "Listing ID is required"),
  shippingAddress: z
    .string()
    .trim()
    .min(5, "Shipping address is required")
    .max(500),
});

export const updateOrderStatusSchema = z.object({
  status: orderStatusSchema,
});

export const adminOrdersQuerySchema = z.object({
  search: z.string().trim().optional(),
  buyerId: z.string().trim().optional(),
  sellerId: z.string().trim().optional(),
  status: orderStatusSchema.optional(),
  paymentStatus: orderPaymentStatusSchema.optional(),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const ordersValidation = {
  orderStatusSchema,
  orderPaymentStatusSchema,
  createOrderSchema,
  updateOrderStatusSchema,
  adminOrdersQuerySchema,
};
