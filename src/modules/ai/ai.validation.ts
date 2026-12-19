import { z } from "zod";

export const chatMessageSchema = z.object({
  role: z.enum(["user", "model"]),
  text: z.string().trim().min(1).max(2000),
});

export const assistantRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Message is required")
    .max(1000, "Message must be 1000 characters or fewer"),
  history: z.array(chatMessageSchema).max(12).optional(),
});

export const aiValidation = {
  chatMessageSchema,
  assistantRequestSchema,
};
