import { Router } from "express";
import {
  optionalAuth,
  requireApprovedSeller,
  requireApprovedSellerOrAdmin,
  requireRole,
  verifyAuth,
} from "../../middlewares";
import { listingsController } from "./listings.controller";

const router = Router();

// Static & privileged routes MUST precede /:id
router.get("/featured", listingsController.getFeaturedListings);
router.get(
  "/my-listings",
  verifyAuth,
  requireApprovedSeller,
  listingsController.getMyListings
);
router.get(
  "/admin/all",
  verifyAuth,
  requireRole("admin"),
  listingsController.getAdminListings
);

// Public search / browse & single view
router.get("/", listingsController.getPublicListings);
router.get("/:id", optionalAuth, listingsController.getListingById);

// Seller create
router.post(
  "/",
  verifyAuth,
  requireApprovedSeller,
  listingsController.createListing
);

// Admin moderation
router.patch(
  "/:id/status",
  verifyAuth,
  requireRole("admin"),
  listingsController.updateListingStatus
);
router.patch(
  "/:id/feature",
  verifyAuth,
  requireRole("admin"),
  listingsController.toggleListingFeature
);

// Owner (approved seller) or admin edit/delete
router.patch(
  "/:id",
  verifyAuth,
  requireApprovedSellerOrAdmin,
  listingsController.updateListing
);
router.delete(
  "/:id",
  verifyAuth,
  requireApprovedSellerOrAdmin,
  listingsController.deleteListing
);

export const listingsRoutes = router;
