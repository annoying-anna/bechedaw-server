import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(6, "Password must be at least 6 characters long")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter");

export const registerRoleSchema = z.enum(["user", "seller"]);

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.email("Please provide a valid email address"),
  password: passwordSchema,
  role: registerRoleSchema.default("user"),
  profileImage: z.url("Profile image must be a valid URL").optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(300).optional(),
  businessName: z.string().trim().max(120).optional(),
  businessDescription: z.string().trim().max(1000).optional(),
});

export const loginSchema = z.object({
  email: z.email("Please provide a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const authValidation = {
  passwordSchema,
  registerRoleSchema,
  registerSchema,
  loginSchema,
};
