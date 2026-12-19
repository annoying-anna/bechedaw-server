import { Request, Response } from "express";
import { z } from "zod";
import {
  ApiError,
  catchAsync,
  getStringParam,
  sendResponse,
} from "../../utils";
import { sellerApplicationsService } from "./sellerApplications.service";
import {
  createSellerApplicationSchema,
  reviewSellerApplicationSchema,
  sellerApplicationStatusSchema,
} from "./sellerApplications.validation";

const listQuerySchema = z.object({
  status: sellerApplicationStatusSchema.optional(),
});

const submitApplication = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const payload = createSellerApplicationSchema.parse(req.body);
  const application = await sellerApplicationsService.submitApplication(
    req.user.id,
    payload
  );

  sendResponse(res, {
    success: true,
    statusCode: 201,
    message: "Seller application submitted successfully",
    data: application,
  });
});

const getMyApplications = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const applications = await sellerApplicationsService.getMyApplications(
    req.user.id
  );

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Seller application status fetched successfully",
    data: applications,
  });
});

const listApplications = catchAsync(async (req: Request, res: Response) => {
  const { status } = listQuerySchema.parse(req.query);
  const applications = await sellerApplicationsService.listApplications(status);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Seller applications fetched successfully",
    data: applications,
  });
});

const reviewApplication = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const id = getStringParam(req.params.id, "id");
  const { status } = reviewSellerApplicationSchema.parse(req.body);
  const updated = await sellerApplicationsService.reviewApplication(
    id,
    req.user.id,
    status
  );

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: `Seller application ${status} successfully`,
    data: updated,
  });
});

export const sellerApplicationsController = {
  submitApplication,
  getMyApplications,
  listApplications,
  reviewApplication,
};
