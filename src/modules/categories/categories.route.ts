import { Router } from "express";
import { optionalAuth, requireRole, verifyAuth } from "../../middlewares";
import { categoriesController } from "./categories.controller";

const router = Router();

// Public (admin may pass ?includeInactive=true)
router.get("/", optionalAuth, categoriesController.listCategories);

// Admin only CRUD
router.post(
  "/",
  verifyAuth,
  requireRole("admin"),
  categoriesController.createCategory
);
router.patch(
  "/:id",
  verifyAuth,
  requireRole("admin"),
  categoriesController.updateCategory
);
router.delete(
  "/:id",
  verifyAuth,
  requireRole("admin"),
  categoriesController.deleteCategory
);

export const categoriesRoutes = router;
