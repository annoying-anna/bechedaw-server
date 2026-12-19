import { ObjectId, type Filter } from "mongodb";
import {
  getListingsCollection,
  getOrdersCollection,
  getPaymentsCollection,
  getUsersCollection,
} from "../../config";
import type { IAuthUser } from "../users/users.interface";
import { ApiError, escapeRegex, toObjectId } from "../../utils";
import type { IOrder, OrderPaymentStatus, OrderStatus } from "./orders.interface";

const createOrder = async (
  buyerId: string,
  payload: { listingId: string; shippingAddress: string }
) => {
  const listingObjectId = toObjectId(payload.listingId, "listing ID");
  const listing = await getListingsCollection().findOne({
    _id: listingObjectId,
    isDeleted: { $ne: true },
  });

  if (!listing) {
    throw new ApiError(404, "Listing not found");
  }

  if (listing.status === "sold") {
    throw new ApiError(400, "This listing has already been sold");
  }

  if (listing.status !== "approved" && listing.status !== "active") {
    throw new ApiError(400, "This listing is not available for purchase");
  }

  if (String(listing.sellerId) === buyerId) {
    throw new ApiError(400, "You cannot purchase your own listing");
  }

  // Strictly derive price and sellerId from database
  const now = new Date();
  const doc: IOrder = {
    buyerId,
    sellerId: String(listing.sellerId),
    listingId: String(listing._id),
    amount: listing.price,
    status: "pending",
    paymentStatus: "unpaid",
    shippingAddress: payload.shippingAddress,
    createdAt: now,
    updatedAt: now,
  };

  const result = await getOrdersCollection().insertOne(doc);
  return { ...doc, _id: result.insertedId };
};

const getMyOrders = async (buyerId: string) => {
  return getOrdersCollection()
    .find({ buyerId })
    .sort({ createdAt: -1 })
    .toArray();
};

const getMySales = async (sellerId: string) => {
  return getOrdersCollection()
    .find({ sellerId })
    .sort({ createdAt: -1 })
    .toArray();
};

const getOrderById = async (id: string, actor: IAuthUser) => {
  const objectId = toObjectId(id, "order ID");
  const order = await getOrdersCollection().findOne({ _id: objectId });

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  const isBuyer = String(order.buyerId) === actor.id;
  const isSeller = String(order.sellerId) === actor.id;
  const isAdmin = actor.role === "admin";

  if (!isBuyer && !isSeller && !isAdmin) {
    throw new ApiError(
      403,
      "Forbidden: you do not have access to this order"
    );
  }

  return order;
};

const updateOrderStatus = async (
  id: string,
  actor: IAuthUser,
  nextStatus: OrderStatus
) => {
  const orders = getOrdersCollection();
  const objectId = toObjectId(id, "order ID");
  const order = await orders.findOne({ _id: objectId });

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  const isBuyer = String(order.buyerId) === actor.id;
  const isSeller = String(order.sellerId) === actor.id;
  const isAdmin = actor.role === "admin";

  if (!isBuyer && !isSeller && !isAdmin) {
    throw new ApiError(
      403,
      "Forbidden: you do not have permission to update this order"
    );
  }

  const currentStatus = order.status;

  if (currentStatus === "cancelled" || currentStatus === "refunded") {
    throw new ApiError(
      400,
      `Cannot modify an order that is already ${currentStatus}`
    );
  }

  if (currentStatus === nextStatus) {
    throw new ApiError(400, `Order is already in "${nextStatus}" status`);
  }

  const updateSet: Record<string, unknown> = {
    status: nextStatus,
    updatedAt: new Date(),
  };

  if (nextStatus === "shipped") {
    if (!isSeller && !isAdmin) {
      throw new ApiError(403, "Only the seller or admin can mark an order as shipped");
    }
    if (order.paymentStatus !== "paid") {
      throw new ApiError(400, "Cannot ship an unpaid order");
    }
    if (currentStatus !== "confirmed") {
      throw new ApiError(
        400,
        `Invalid status transition: cannot move from "${currentStatus}" to "shipped"`
      );
    }
  } else if (nextStatus === "delivered") {
    if (!isBuyer && !isSeller && !isAdmin) {
      throw new ApiError(403, "You are not authorized to mark this order as delivered");
    }
    if (order.paymentStatus !== "paid") {
      throw new ApiError(400, "Cannot mark an unpaid order as delivered");
    }
    if (currentStatus !== "shipped") {
      throw new ApiError(
        400,
        `Invalid status transition: cannot move from "${currentStatus}" to "delivered"`
      );
    }
  } else if (nextStatus === "cancelled") {
    if (!isAdmin) {
      throw new ApiError(403, "Only admins can cancel orders via this endpoint");
    }
    if (currentStatus === "delivered") {
      throw new ApiError(400, "Cannot cancel an already delivered order");
    }
  } else if (nextStatus === "refunded") {
    if (!isAdmin) {
      throw new ApiError(403, "Only admins can refund orders");
    }
    if (order.paymentStatus !== "paid") {
      throw new ApiError(400, "Only paid orders can be refunded");
    }
    updateSet.paymentStatus = "refunded";
  } else {
    throw new ApiError(
      400,
      `Invalid status transition: "${currentStatus}" -> "${nextStatus}"`
    );
  }

  const updated = await orders.findOneAndUpdate(
    { _id: objectId },
    { $set: updateSet },
    { returnDocument: "after" }
  );

  if (nextStatus === "refunded") {
    await getPaymentsCollection().updateMany(
      { orderId: String(order._id), status: "paid" },
      { $set: { status: "refunded" } }
    );
  }

  return updated;
};

interface AdminOrdersQuery {
  search?: string;
  status?: OrderStatus;
  paymentStatus?: OrderPaymentStatus;
  startDate?: string;
  endDate?: string;
  page: number;
  limit: number;
}

const getAdminOrders = async (query: AdminOrdersQuery) => {
  const filter: Filter<IOrder> = {};

  if (query.status) {
    filter.status = query.status;
  }

  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus;
  }

  if (query.startDate || query.endDate) {
    const createdAtFilter: { $gte?: Date; $lte?: Date } = {};
    if (query.startDate) {
      const start = new Date(query.startDate);
      if (Number.isNaN(start.getTime())) {
        throw new ApiError(400, "Invalid startDate parameter");
      }
      createdAtFilter.$gte = start;
    }
    if (query.endDate) {
      const end = new Date(query.endDate);
      if (Number.isNaN(end.getTime())) {
        throw new ApiError(400, "Invalid endDate parameter");
      }
      createdAtFilter.$lte = end;
    }
    filter.createdAt = createdAtFilter;
  }

  if (query.search) {
    const orConditions: Filter<IOrder>[] = [];

    if (ObjectId.isValid(query.search)) {
      orConditions.push({ _id: new ObjectId(query.search) });
    }

    const userRegex = new RegExp(escapeRegex(query.search), "i");
    const matchingUsers = await getUsersCollection()
      .find(
        { $or: [{ name: userRegex }, { email: userRegex }] },
        { projection: { _id: 1 } }
      )
      .toArray();

    const matchedIds = matchingUsers.map((u) => String(u._id));
    if (matchedIds.length > 0) {
      orConditions.push({ buyerId: { $in: matchedIds } });
      orConditions.push({ sellerId: { $in: matchedIds } });
    }

    if (orConditions.length === 0) {
      return {
        data: [],
        meta: {
          page: query.page,
          limit: query.limit,
          total: 0,
          totalPages: 1,
        },
      };
    }

    filter.$or = orConditions;
  }

  const orders = getOrdersCollection();
  const skip = (query.page - 1) * query.limit;

  const [data, total] = await Promise.all([
    orders
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .toArray(),
    orders.countDocuments(filter),
  ]);

  return {
    data,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
};

export const ordersService = {
  createOrder,
  getMyOrders,
  getMySales,
  getOrderById,
  updateOrderStatus,
  getAdminOrders,
};
