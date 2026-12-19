import { Request, Response } from "express";
import {
  ApiError,
  catchAsync,
  getStringParam,
  sendResponse,
} from "../../utils";
import { listingsService } from "./listings.service";
import {
  createListingSchema,
  listingQuerySchema,
  toggleFeatureSchema,
  updateListingSchema,
  updateListingStatusSchema,
} from "./listings.validation";

const getPublicListings = catchAsync(async (req: Request, res: Response) => {
  const query = listingQuerySchema.parse(req.query);
  const result = await listingsService.queryListings(query, false);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Listings fetched successfully",
    meta: result.meta,
    data: result.data,
  });
});

const getFeaturedListings = catchAsync(async (req: Request, res: Response) => {
  const rawLimit = Number(req.query.limit);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : 8;
  const listings = await listingsService.getFeaturedListings(limit);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Featured listings fetched successfully",
    data: listings,
  });
});

const getListingById = catchAsync(async (req: Request, res: Response) => {
  const id = getStringParam(req.params.id, "id");
  const listing = await listingsService.getListingById(id, req.user);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Listing details fetched successfully",
    data: listing,
  });
});

const getMyListings = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const listings = await listingsService.getMyListings(req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Seller listings fetched successfully",
    data: listings,
  });
});

const createListing = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const payload = createListingSchema.parse(req.body);
  const listing = await listingsService.createListing(req.user.id, payload);

  sendResponse(res, {
    success: true,
    statusCode: 201,
    message: "Listing submitted for admin approval",
    data: listing,
  });
});

const updateListing = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const id = getStringParam(req.params.id, "id");
  const payload = updateListingSchema.parse(req.body);
  const updated = await listingsService.updateListing(id, req.user, payload);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Listing updated successfully",
    data: updated,
  });
});

const deleteListing = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const id = getStringParam(req.params.id, "id");
  const result = await listingsService.deleteListing(id, req.user);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: result.archived
      ? "Listing archived safely to preserve existing order history"
      : "Listing deleted successfully",
    data: result,
  });
});

const getAdminListings = catchAsync(async (req: Request, res: Response) => {
  const query = listingQuerySchema.parse(req.query);
  const result = await listingsService.queryListings(query, true);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "All listings fetched successfully",
    meta: result.meta,
    data: result.data,
  });
});

const updateListingStatus = catchAsync(async (req: Request, res: Response) => {
  const id = getStringParam(req.params.id, "id");
  const { status } = updateListingStatusSchema.parse(req.body);
  const updated = await listingsService.updateListingStatus(id, status);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: `Listing status updated to ${status}`,
    data: updated,
  });
});

const toggleListingFeature = catchAsync(async (req: Request, res: Response) => {
  const id = getStringParam(req.params.id, "id");
  const parsed = toggleFeatureSchema.parse(req.body);
  const updated = await listingsService.toggleListingFeature(
    id,
    parsed?.isFeatured
  );

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: updated?.isFeatured
      ? "Listing marked as featured"
      : "Listing removed from featured",
    data: updated,
  });
});

export const listingsController = {
  getPublicListings,
  getFeaturedListings,
  getListingById,
  getMyListings,
  createListing,
  updateListing,
  deleteListing,
  getAdminListings,
  updateListingStatus,
  toggleListingFeature,
};
