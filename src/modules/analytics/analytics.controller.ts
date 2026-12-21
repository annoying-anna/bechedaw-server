import { Request, Response } from "express";
import { ApiError, catchAsync, sendResponse } from "../../utils";
import { analyticsService } from "./analytics.service";

const getUserAnalytics = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const data = await analyticsService.getUserAnalytics(req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "User analytics fetched successfully",
    data,
  });
});

const getSellerAnalytics = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const data = await analyticsService.getSellerAnalytics(req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Seller analytics fetched successfully",
    data,
  });
});

const getAdminAnalytics = catchAsync(async (_req: Request, res: Response) => {
  const data = await analyticsService.getAdminAnalytics();

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Admin analytics fetched successfully",
    data,
  });
});

const getPublicStats = catchAsync(async (_req: Request, res: Response) => {
  const data = await analyticsService.getPublicStats();

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Public marketplace stats fetched successfully",
    data,
  });
});

export const analyticsController = {
  getPublicStats,
  getUserAnalytics,
  getSellerAnalytics,
  getAdminAnalytics,
};
