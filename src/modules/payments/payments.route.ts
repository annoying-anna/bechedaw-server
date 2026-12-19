import { Router } from "express";
import {
  requireApprovedSeller,
  requireRole,
  verifyAuth,
} from "../../middlewares";
import { paymentsController } from "./payments.controller";

const router = Router();

// Note: POST /api/payments/webhook is mounted directly in src/app.ts
// with express.raw({ type: "application/json" }) BEFORE express.json().

router.post(
  "/create-checkout-session",
  verifyAuth,
  paymentsController.createCheckoutSession
);
router.post("/verify", verifyAuth, paymentsController.verifyPayment);
router.get("/my-payments", verifyAuth, paymentsController.getMyPayments);
router.get(
  "/my-sales",
  verifyAuth,
  requireApprovedSeller,
  paymentsController.getMySalesPayments
);
router.get(
  "/admin/all",
  verifyAuth,
  requireRole("admin"),
  paymentsController.getAdminPayments
);

export const paymentsRoutes = router;
