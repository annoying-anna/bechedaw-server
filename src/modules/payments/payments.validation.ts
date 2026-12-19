import { z } from "zod";

export const paymentStatusSchema = z.enum([
  "pending",
  "paid",
  "failed",
  "refunded",
]);

export const initiatePaymentSchema = z.object({
  orderId: z.string().trim().min(1, "Order ID is required"),
  method: z.string().trim().min(2, "Payment method is required").max(50),
});

export const verifyPaymentSchema = z.object({
  orderId: z.string().trim().min(1, "Order ID is required"),
  transactionId: z.string().trim().min(1, "Transaction ID is required"),
  amount: z.number().positive("Amount must be positive").optional(),
  status: paymentStatusSchema,
  gatewayResponse: z.record(z.string(), z.unknown()).optional(),
});

export const paymentsValidation = {
  paymentStatusSchema,
  initiatePaymentSchema,
  verifyPaymentSchema,
};
