import { Router } from "express";
import { requireRole, verifyAuth } from "../../middlewares";
import { reviewsController } from "./reviews.controller";

const router = Router();

// Static routes first
router.get("/testimonials", reviewsController.getTestimonials);
router.post("/", verifyAuth, reviewsController.createReview);
router.get("/my-reviews", verifyAuth, reviewsController.getMyReviews);
router.get(
  "/admin/all",
  verifyAuth,
  requireRole("admin"),
  reviewsController.getAdminReviews
);

// Public seller & listing review feeds
router.get("/seller/:sellerId", reviewsController.getSellerReviews);
router.get("/listing/:listingId", reviewsController.getListingReviews);

// Admin moderation
router.delete(
  "/:id",
  verifyAuth,
  requireRole("admin"),
  reviewsController.deleteReview
);

export const reviewsRoutes = router;
