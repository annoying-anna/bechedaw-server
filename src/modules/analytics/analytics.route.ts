import { Router } from "express";
import {
  requireApprovedSeller,
  requireRole,
  verifyAuth,
} from "../../middlewares";
import { analyticsController } from "./analytics.controller";

const router = Router();

router.get("/public", analyticsController.getPublicStats);
router.get("/user", verifyAuth, analyticsController.getUserAnalytics);
router.get(
  "/seller",
  verifyAuth,
  requireApprovedSeller,
  analyticsController.getSellerAnalytics
);
router.get(
  "/admin",
  verifyAuth,
  requireRole("admin"),
  analyticsController.getAdminAnalytics
);

export const analyticsRoutes = router;
