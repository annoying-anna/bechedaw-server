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

export const ordersValidation = {
  orderStatusSchema,
  orderPaymentStatusSchema,
  createOrderSchema,
  updateOrderStatusSchema,
};
