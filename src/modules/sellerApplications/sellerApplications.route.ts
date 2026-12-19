import { Router } from "express";
import { requireRole, verifyAuth } from "../../middlewares";
import { sellerApplicationsController } from "./sellerApplications.controller";

const router = Router();

// User routes (static /me before /:id)
router.post(
  "/",
  verifyAuth,
  requireRole("user"),
  sellerApplicationsController.submitApplication
);
router.get(
  "/me",
  verifyAuth,
  sellerApplicationsController.getMyApplications
);

// Admin routes
router.get(
  "/",
  verifyAuth,
  requireRole("admin"),
  sellerApplicationsController.listApplications
);
router.patch(
  "/:id/review",
  verifyAuth,
  requireRole("admin"),
  sellerApplicationsController.reviewApplication
);

export const sellerApplicationsRoutes = router;
