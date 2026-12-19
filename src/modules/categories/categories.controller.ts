import { Request, Response } from "express";
import { catchAsync, getStringParam, sendResponse } from "../../utils";
import { categoriesService } from "./categories.service";
import {
  createCategorySchema,
  updateCategorySchema,
} from "./categories.validation";

const listCategories = catchAsync(async (req: Request, res: Response) => {
  const includeInactiveRequested = req.query.includeInactive === "true";
  const includeInactive =
    includeInactiveRequested && req.user?.role === "admin";

  const categories = await categoriesService.listCategories(includeInactive);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Categories fetched successfully",
    data: categories,
  });
});

const createCategory = catchAsync(async (req: Request, res: Response) => {
  const payload = createCategorySchema.parse(req.body);
  const category = await categoriesService.createCategory(payload);

  sendResponse(res, {
    success: true,
    statusCode: 201,
    message: "Category created successfully",
    data: category,
  });
});

const updateCategory = catchAsync(async (req: Request, res: Response) => {
  const id = getStringParam(req.params.id, "id");
  const payload = updateCategorySchema.parse(req.body);
  const updated = await categoriesService.updateCategory(id, payload);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Category updated successfully",
    data: updated,
  });
});

const deleteCategory = catchAsync(async (req: Request, res: Response) => {
  const id = getStringParam(req.params.id, "id");
  const deleted = await categoriesService.deleteCategory(id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Category deleted successfully",
    data: deleted,
  });
});

export const categoriesController = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
