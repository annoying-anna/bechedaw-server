import { Request, Response } from "express";
import { z } from "zod";
import {
  ApiError,
  catchAsync,
  getStringParam,
  sendResponse,
} from "../../utils";
import { usersService } from "./users.service";
import {
  sellerStatusSchema,
  updateProfileSchema,
  userRoleSchema,
} from "./users.validation";

const optionalBanBodySchema = z
  .object({
    isBanned: z.boolean().optional(),
  })
  .optional();

const listUsersQuerySchema = z.object({
  search: z.string().trim().optional(),
  role: userRoleSchema.optional(),
  sellerStatus: sellerStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const getMe = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const user = await usersService.getMyProfile(req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Profile fetched successfully",
    data: user,
  });
});

const updateMe = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const payload = updateProfileSchema.parse(req.body);
  const updated = await usersService.updateMyProfile(req.user, payload);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Profile updated successfully",
    data: updated,
  });
});

const getWishlist = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const result = await usersService.getWishlist(req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Wishlist fetched successfully",
    data: result,
  });
});

const addToWishlist = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const listingId = getStringParam(req.params.listingId, "listingId");
  const result = await usersService.addToWishlist(req.user.id, listingId);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Listing added to wishlist",
    data: result,
  });
});

const removeFromWishlist = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const listingId = getStringParam(req.params.listingId, "listingId");
  const result = await usersService.removeFromWishlist(req.user.id, listingId);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Listing removed from wishlist",
    data: result,
  });
});

const listUsers = catchAsync(async (req: Request, res: Response) => {
  const query = listUsersQuerySchema.parse(req.query);
  const result = await usersService.listUsers(query);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Users fetched successfully",
    meta: result.meta,
    data: result.data,
  });
});

const getUserById = catchAsync(async (req: Request, res: Response) => {
  const id = getStringParam(req.params.id, "id");
  const user = await usersService.getUserById(id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "User details fetched successfully",
    data: user,
  });
});

const toggleBan = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const id = getStringParam(req.params.id, "id");
  const parsed = optionalBanBodySchema.parse(req.body);
  const updated = await usersService.toggleBanUser(
    req.user.id,
    id,
    parsed?.isBanned
  );

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: updated?.isBanned
      ? "User account banned successfully"
      : "User account unbanned successfully",
    data: updated,
  });
});

const promoteToSeller = catchAsync(async (req: Request, res: Response) => {
  const id = getStringParam(req.params.id, "id");
  const updated = await usersService.promoteUserToSeller(id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "User promoted to approved seller successfully",
    data: updated,
  });
});

export const usersController = {
  getMe,
  updateMe,
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  listUsers,
  getUserById,
  toggleBan,
  promoteToSeller,
};
