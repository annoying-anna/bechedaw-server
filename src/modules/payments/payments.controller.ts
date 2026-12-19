import { Request, Response } from "express";
import { ApiError, catchAsync, sendResponse } from "../../utils";
import { paymentsService } from "./payments.service";
import {
  adminPaymentsQuerySchema,
  createCheckoutSessionSchema,
  verifyCheckoutSessionSchema,
} from "./payments.validation";

const createCheckoutSession = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const { orderId } = createCheckoutSessionSchema.parse(req.body);
  const session = await paymentsService.createCheckoutSession(
    orderId,
    req.user.id
  );

  sendResponse(res, {
    success: true,
    statusCode: 201,
    message: "Stripe checkout session created successfully",
    data: session,
  });
});

const verifyPayment = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const { sessionId } = verifyCheckoutSessionSchema.parse(req.body);
  const result = await paymentsService.verifyCheckoutSession(
    sessionId,
    req.user
  );

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: result.alreadyProcessed
      ? "Payment was already verified and recorded"
      : "refunded" in result && result.refunded
        ? "Listing was already sold; payment has been automatically refunded"
        : "Payment verified and order confirmed",
    data: result,
  });
});

const webhookHandler = catchAsync(async (req: Request, res: Response) => {
  if (!Buffer.isBuffer(req.body)) {
    throw new ApiError(
      400,
      "Expected raw request body for Stripe webhook verification"
    );
  }

  const signature = req.headers["stripe-signature"];
  const sigValue = Array.isArray(signature) ? signature[0] : signature;
  const result = await paymentsService.handleWebhook(req.body, sigValue);

  res.status(200).json(result);
});

const getMyPayments = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const payments = await paymentsService.getMyPayments(req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Payment history fetched successfully",
    data: payments,
  });
});

const getAdminPayments = catchAsync(async (req: Request, res: Response) => {
  const query = adminPaymentsQuerySchema.parse(req.query);
  const result = await paymentsService.getAdminPayments(query);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "All transactions fetched successfully",
    meta: result.meta,
    data: result.data,
  });
});

const getMySalesPayments = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const payments = await paymentsService.getMySalesPayments(req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Seller payment history fetched successfully",
    data: payments,
  });
});

export const paymentsController = {
  createCheckoutSession,
  verifyPayment,
  webhookHandler,
  getMyPayments,
  getMySalesPayments,
  getAdminPayments,
};
