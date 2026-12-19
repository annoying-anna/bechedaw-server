import { z } from "zod";

export const listingConditionSchema = z.enum([
  "new",
  "like-new",
  "used",
  "refurbished",
]);

export const listingStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
  "sold",
  "active",
]);

export const createListingSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(150),
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters")
    .max(3000),
  images: z
    .array(z.url("Each image must be a valid URL"))
    .min(1, "At least one product image is required")
    .max(8, "Maximum 8 images allowed"),
  price: z.number().positive("Price must be greater than 0"),
  categoryId: z.string().trim().min(1, "Category is required"),
  condition: listingConditionSchema,
  location: z.string().trim().min(2, "Location is required").max(120),
});

export const updateListingSchema = createListingSchema.partial();

export const updateListingStatusSchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "sold", "active"]),
});

export const toggleFeatureSchema = z
  .object({
    isFeatured: z.boolean().optional(),
  })
  .optional();

export const listingQuerySchema = z.object({
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  categoryId: z.string().trim().optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  condition: listingConditionSchema.optional(),
  location: z.string().trim().optional(),
  isFeatured: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  sellerId: z.string().trim().optional(),
  status: listingStatusSchema.optional(),
  sort: z
    .enum(["newest", "price_asc", "price_desc", "popular"])
    .default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const listingsValidation = {
  listingConditionSchema,
  listingStatusSchema,
  createListingSchema,
  updateListingSchema,
  updateListingStatusSchema,
  toggleFeatureSchema,
  listingQuerySchema,
};
