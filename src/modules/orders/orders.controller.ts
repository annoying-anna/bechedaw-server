import { Request, Response } from "express";
import {
  ApiError,
  catchAsync,
  getStringParam,
  sendResponse,
} from "../../utils";
import { ordersService } from "./orders.service";
import {
  adminOrdersQuerySchema,
  createOrderSchema,
  updateOrderStatusSchema,
} from "./orders.validation";

const createOrder = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const payload = createOrderSchema.parse(req.body);
  const order = await ordersService.createOrder(req.user.id, payload);

  sendResponse(res, {
    success: true,
    statusCode: 201,
    message: "Order created successfully",
    data: order,
  });
});

const getMyOrders = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const orders = await ordersService.getMyOrders(req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "My orders fetched successfully",
    data: orders,
  });
});

const getMySales = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const sales = await ordersService.getMySales(req.user.id);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "My sales fetched successfully",
    data: sales,
  });
});

const getOrderById = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const id = getStringParam(req.params.id, "id");
  const order = await ordersService.getOrderById(id, req.user);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Order details fetched successfully",
    data: order,
  });
});

const updateOrderStatus = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new ApiError(401, "Authentication required");
  const id = getStringParam(req.params.id, "id");
  const { status } = updateOrderStatusSchema.parse(req.body);
  const updated = await ordersService.updateOrderStatus(id, req.user, status);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: `Order status updated to ${status}`,
    data: updated,
  });
});

const getAdminOrders = catchAsync(async (req: Request, res: Response) => {
  const query = adminOrdersQuerySchema.parse(req.query);
  const result = await ordersService.getAdminOrders(query);

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "All orders fetched successfully",
    meta: result.meta,
    data: result.data,
  });
});

export const ordersController = {
  createOrder,
  getMyOrders,
  getMySales,
  getOrderById,
  updateOrderStatus,
  getAdminOrders,
};
