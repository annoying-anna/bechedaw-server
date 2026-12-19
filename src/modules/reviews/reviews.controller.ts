import { Request, Response } from "express";
import { z } from "zod";
import {
  ApiError,
  catchAsync,
  getStringParam,
  sendResponse,
} from "../../utils";
import { reviewsService } from "./reviews.service";
import { createReviewSchema } from "./reviews.validation";

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const createReview = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const payload = createReviewSchema.parse(req.body);
  const review = await reviewsService.createReview(req.user.id, payload);

  sendResponse(res, {
    success: true,
    statusCode: 201,
    message: "Review submitted successfully",
    data: review,
  });
});

const getMyReviews = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const reviews = await reviewsService.getMyReviews(req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "My reviews fetched successfully",
    data: reviews,
  });
});

const getSellerReviews = catchAsync(async (req: Request, res: Response) => {
  const sellerId = getStringParam(req.params.sellerId, "sellerId");
  const result = await reviewsService.getSellerReviews(sellerId);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Seller reviews fetched successfully",
    data: result,
  });
});

const getListingReviews = catchAsync(async (req: Request, res: Response) => {
  const listingId = getStringParam(req.params.listingId, "listingId");
  const result = await reviewsService.getListingReviews(listingId);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Listing reviews fetched successfully",
    data: result,
  });
});

const getAdminReviews = catchAsync(async (req: Request, res: Response) => {
  const { page, limit } = paginationSchema.parse(req.query);
  const result = await reviewsService.getAdminReviews(page, limit);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "All reviews fetched successfully",
    meta: result.meta,
    data: result.data,
  });
});

const deleteReview = catchAsync(async (req: Request, res: Response) => {
  const id = getStringParam(req.params.id, "id");
  const deleted = await reviewsService.deleteReview(id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Review removed successfully",
    data: deleted,
  });
});

const getTestimonials = catchAsync(async (req: Request, res: Response) => {
  const rawLimit = Number(req.query.limit);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : 6;
  const testimonials = await reviewsService.getTestimonials(limit);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Testimonials fetched successfully",
    data: testimonials,
  });
});

export const reviewsController = {
  createReview,
  getMyReviews,
  getSellerReviews,
  getListingReviews,
  getTestimonials,
  getAdminReviews,
  deleteReview,
};
