import { z } from "zod";

export const chatMessageSchema = z.object({
  role: z.enum(["user", "model"]),
  text: z.string().trim().min(1).max(1000),
});

export const assistantRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Message is required")
    .max(800, "Message must be 800 characters or fewer"),
  history: z.array(chatMessageSchema).max(10).optional(),
});

export const aiValidation = {
  chatMessageSchema,
  assistantRequestSchema,
};
