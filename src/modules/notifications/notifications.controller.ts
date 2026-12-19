import { Request, Response } from "express";
import {
  ApiError,
  catchAsync,
  getStringParam,
  sendResponse,
} from "../../utils";
import { notificationsService } from "./notifications.service";

const listMyNotifications = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const rawLimit = Number(req.query.limit);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : 50;
  const result = await notificationsService.getUserNotifications(
    req.user.id,
    limit
  );

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Notifications fetched successfully",
    data: result,
  });
});

const markAsRead = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const id = getStringParam(req.params.id, "id");
  const updated = await notificationsService.markAsRead(id, req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Notification marked as read",
    data: updated,
  });
});

const markAllAsRead = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const result = await notificationsService.markAllAsRead(req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "All notifications marked as read",
    data: result,
  });
});

export const notificationsController = {
  listMyNotifications,
  markAsRead,
  markAllAsRead,
};
