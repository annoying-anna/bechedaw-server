import { z } from "zod";

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, "Category name is required").max(80),
  description: z.string().trim().min(5, "Description is required").max(500),
  image: z.url("Category image must be a valid URL"),
  isActive: z.boolean().default(true),
});

export const updateCategorySchema = createCategorySchema.partial();

export const categoriesValidation = {
  createCategorySchema,
  updateCategorySchema,
};
