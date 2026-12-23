import { ObjectId, type Filter } from "mongodb";
import {
  getListingsCollection,
  getOrdersCollection,
  getPaymentsCollection,
  getUsersCollection,
} from "../../config";
import { getStripe } from "../../lib/stripe";
import { notificationsService } from "../notifications/notifications.service";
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

  const orders = getOrdersCollection();
  const normalizedListingId = String(listing._id);
  const now = new Date();

  // Reuse an existing unpaid pending order for the same buyer + listing
  const existingUnpaid = await orders.findOneAndUpdate(
    {
      buyerId,
      listingId: normalizedListingId,
      status: "pending",
      paymentStatus: "unpaid",
    },
    {
      $set: {
        amount: listing.price,
        shippingAddress: payload.shippingAddress,
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );

  if (existingUnpaid) {
    return existingUnpaid;
  }

  // Strictly derive price and sellerId from database
  const doc: IOrder = {
    buyerId,
    sellerId: String(listing.sellerId),
    listingId: normalizedListingId,
    amount: listing.price,
    status: "pending",
    paymentStatus: "unpaid",
    shippingAddress: payload.shippingAddress,
    createdAt: now,
    updatedAt: now,
  };

  const result = await orders.insertOne(doc);
  const createdOrder = { ...doc, _id: result.insertedId };

  await notificationsService.createNotification({
    userId: String(listing.sellerId),
    type: "order_placed",
    title: "New Order Placed",
    message: `A buyer placed an order for "${listing.title}".`,
    link: "/dashboard/seller/sales",
  });

  return createdOrder;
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
  const isSeller = actor.role === "seller" && actor.sellerStatus === "approved" &&
    String(order.sellerId) === actor.id;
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
  const payments = getPaymentsCollection();
  const objectId = toObjectId(id, "order ID");
  const order = await orders.findOne({ _id: objectId });

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  const isBuyer = String(order.buyerId) === actor.id;
  const isSeller = actor.role === "seller" && actor.sellerStatus === "approved" &&
    String(order.sellerId) === actor.id;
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
      throw new ApiError(
        403,
        "Only the seller or admin can mark an order as shipped"
      );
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
      throw new ApiError(
        403,
        "You are not authorized to mark this order as delivered"
      );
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
    const buyerCanCancelUnpaid =
      isBuyer && currentStatus === "pending" && order.paymentStatus === "unpaid";

    if (!isAdmin && !buyerCanCancelUnpaid) {
      throw new ApiError(
        403,
        "Buyers can only cancel their own unpaid pending orders"
      );
    }
    if (currentStatus !== "pending" || order.paymentStatus !== "unpaid") {
      throw new ApiError(400, "Only unpaid pending orders can be cancelled. Refund paid orders instead.");
    }
  } else if (nextStatus === "refunded") {
    if (!isAdmin) {
      throw new ApiError(403, "Only admins can refund orders");
    }
    if (order.paymentStatus !== "paid") {
      throw new ApiError(400, "Only paid orders can be refunded");
    }

    const paidPayment = await payments.findOne({
      orderId: String(order._id),
      status: "paid",
    });

    const storedPaymentIntent =
      typeof paidPayment?.gatewayResponse?.paymentIntent === "string"
        ? paidPayment.gatewayResponse.paymentIntent
        : paidPayment?.transactionId?.startsWith("pi_")
          ? paidPayment.transactionId
          : null;

    const isSeedTransaction =
      Boolean(paidPayment?.transactionId?.startsWith("pi_seed_")) ||
      Boolean(storedPaymentIntent?.startsWith("pi_seed_"));

    if (!isSeedTransaction) {
      if (!storedPaymentIntent) {
        throw new ApiError(
          400,
          "No Stripe payment intent found for this order to process a refund"
        );
      }

      const stripe = getStripe();
      await stripe.refunds.create({
        payment_intent: storedPaymentIntent,
      }, { idempotencyKey: `admin-refund-${storedPaymentIntent}` });
    }

    updateSet.paymentStatus = "refunded";
  } else {
    throw new ApiError(
      400,
      `Invalid status transition: "${currentStatus}" -> "${nextStatus}"`
    );
  }

  const updated = await orders.findOneAndUpdate(
    { _id: objectId, status: currentStatus, paymentStatus: order.paymentStatus },
    { $set: updateSet },
    { returnDocument: "after" }
  );

  if (!updated) throw new ApiError(409, "Order changed. Refresh before retrying.");

  if (nextStatus === "refunded") {
    await payments.updateMany(
      { orderId: String(order._id), status: "paid" },
      { $set: { status: "refunded" } }
    );
  }

  const orderIdStr = String(order._id);
  if (nextStatus === "shipped") {
    await notificationsService.createNotification({
      userId: String(order.buyerId),
      type: "order_status",
      title: "Order Shipped",
      message: `Your order #${orderIdStr.slice(-6)} has been marked as shipped.`,
      link: `/dashboard/user/orders/${orderIdStr}`,
    });
  } else if (nextStatus === "delivered") {
    await notificationsService.createNotification({
      userId: String(order.sellerId),
      type: "order_status",
      title: "Order Delivered",
      message: `Order #${orderIdStr.slice(-6)} has been marked as delivered.`,
      link: "/dashboard/seller/sales",
    });
    if (!isBuyer) {
      await notificationsService.createNotification({
        userId: String(order.buyerId),
        type: "order_status",
        title: "Order Delivered",
        message: `Your order #${orderIdStr.slice(-6)} is delivered. You can now leave a review!`,
        link: `/dashboard/user/orders/${orderIdStr}`,
      });
    }
  } else if (nextStatus === "cancelled") {
    const recipientId = isBuyer ? String(order.sellerId) : String(order.buyerId);
    await notificationsService.createNotification({
      userId: recipientId,
      type: "order_status",
      title: "Order Cancelled",
      message: `Order #${orderIdStr.slice(-6)} has been cancelled.`,
      link: isBuyer
        ? "/dashboard/seller/sales"
        : `/dashboard/user/orders/${orderIdStr}`,
    });
  } else if (nextStatus === "refunded") {
    await Promise.all([
      notificationsService.createNotification({
        userId: String(order.buyerId),
        type: "order_status",
        title: "Order Refunded",
        message: `Your payment for order #${orderIdStr.slice(-6)} has been refunded via Stripe.`,
        link: `/dashboard/user/orders/${orderIdStr}`,
      }),
      notificationsService.createNotification({
        userId: String(order.sellerId),
        type: "order_status",
        title: "Order Refunded",
        message: `Order #${orderIdStr.slice(-6)} has been refunded by an admin.`,
        link: "/dashboard/seller/sales",
      }),
    ]);
  }

  return updated;
};

interface AdminOrdersQuery {
  search?: string;
  buyerId?: string;
  sellerId?: string;
  status?: OrderStatus;
  paymentStatus?: OrderPaymentStatus;
  startDate?: string;
  endDate?: string;
  page: number;
  limit: number;
}

const getAdminOrders = async (query: AdminOrdersQuery) => {
  const filter: Filter<IOrder> = {};

  if (query.buyerId) {
    filter.buyerId = query.buyerId;
  }

  if (query.sellerId) {
    filter.sellerId = query.sellerId;
  }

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
