import { Router } from "express";
import { requireRole, verifyAuth } from "../../middlewares";
import { usersController } from "./users.controller";

const router = Router();

// Authenticated current user routes (must precede /:id)
router.get("/me", verifyAuth, usersController.getMe);
router.patch("/me", verifyAuth, usersController.updateMe);

// Authenticated wishlist routes
router.get("/wishlist", verifyAuth, usersController.getWishlist);
router.post(
  "/wishlist/:listingId",
  verifyAuth,
  usersController.addToWishlist
);
router.delete(
  "/wishlist/:listingId",
  verifyAuth,
  usersController.removeFromWishlist
);

// Admin user management routes
router.get("/", verifyAuth, requireRole("admin"), usersController.listUsers);
router.get(
  "/:id",
  verifyAuth,
  requireRole("admin"),
  usersController.getUserById
);
router.patch(
  "/:id/ban",
  verifyAuth,
  requireRole("admin"),
  usersController.toggleBan
);
router.patch(
  "/:id/promote",
  verifyAuth,
  requireRole("admin"),
  usersController.promoteToSeller
);

export const usersRoutes = router;
