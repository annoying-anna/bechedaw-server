import { Router } from "express";
import {
  requireApprovedSeller,
  requireRole,
  verifyAuth,
} from "../../middlewares";
import { ordersController } from "./orders.controller";

const router = Router();

// Static routes MUST precede /:id
router.get("/my-orders", verifyAuth, ordersController.getMyOrders);
router.get(
  "/my-sales",
  verifyAuth,
  requireApprovedSeller,
  ordersController.getMySales
);
router.get(
  "/admin/all",
  verifyAuth,
  requireRole("admin"),
  ordersController.getAdminOrders
);

// Create & view/update single order
router.post("/", verifyAuth, ordersController.createOrder);
router.get("/:id", verifyAuth, ordersController.getOrderById);
router.patch("/:id/status", verifyAuth, ordersController.updateOrderStatus);

export const ordersRoutes = router;
