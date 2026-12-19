import { z } from "zod";

export const paymentStatusSchema = z.enum([
  "pending",
  "paid",
  "failed",
  "refunded",
]);

export const createCheckoutSessionSchema = z.object({
  orderId: z.string().trim().min(1, "Order ID is required"),
});

export const verifyCheckoutSessionSchema = z.object({
  sessionId: z.string().trim().min(1, "Stripe session ID is required"),
});

export const adminPaymentsQuerySchema = z.object({
  status: paymentStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const paymentsValidation = {
  paymentStatusSchema,
  createCheckoutSessionSchema,
  verifyCheckoutSessionSchema,
  adminPaymentsQuerySchema,
};
