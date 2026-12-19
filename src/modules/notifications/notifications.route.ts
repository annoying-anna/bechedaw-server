import { Router } from "express";
import { verifyAuth } from "../../middlewares";
import { notificationsController } from "./notifications.controller";

const router = Router();

router.get("/", verifyAuth, notificationsController.listMyNotifications);
router.patch(
  "/read-all",
  verifyAuth,
  notificationsController.markAllAsRead
);
router.patch("/:id/read", verifyAuth, notificationsController.markAsRead);

export const notificationsRoutes = router;
