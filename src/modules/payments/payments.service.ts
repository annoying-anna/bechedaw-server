import { MongoServerError, ObjectId, type Document } from "mongodb";
import type Stripe from "stripe";
import {
  env,
  getListingsCollection,
  getMongoClient,
  getOrdersCollection,
  getPaymentsCollection,
} from "../../config";
import { getStripe } from "../../lib/stripe";
import { notificationsService } from "../notifications/notifications.service";
import type { IAuthUser } from "../users/users.interface";
import { ApiError, toObjectId } from "../../utils";
import type { IPayment, PaymentStatus } from "./payments.interface";

const isDuplicateKeyError = (error: unknown): boolean =>
  error instanceof MongoServerError && error.code === 11000;

const createCheckoutSession = async (orderId: string, buyerId: string) => {
  const orderObjectId = toObjectId(orderId, "order ID");
  const order = await getOrdersCollection().findOne({ _id: orderObjectId });

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (String(order.buyerId) !== buyerId) {
    throw new ApiError(
      403,
      "Forbidden: you can only pay for your own orders"
    );
  }

  if (order.status === "cancelled" || order.status === "refunded") {
    throw new ApiError(
      400,
      `Cannot initiate payment for a ${order.status} order`
    );
  }

  if (order.status !== "pending" || order.paymentStatus !== "unpaid") {
    throw new ApiError(409, "Only pending, unpaid orders can enter checkout");
  }

  const listingObjectId = toObjectId(String(order.listingId), "listing ID");
  const listing = await getListingsCollection().findOne({
    _id: listingObjectId,
    isDeleted: { $ne: true },
  });

  if (!listing) {
    throw new ApiError(404, "Associated listing no longer exists");
  }

  if (!["approved", "active"].includes(listing.status) ||
      listing.price !== order.amount || String(listing.sellerId) !== String(order.sellerId)) {
    throw new ApiError(409, "Listing changed or unavailable. Review the listing before checkout.");
  }

  // Strictly use order amount stored in MongoDB
  const unitAmount = Math.round(order.amount * 100);
  if (!Number.isFinite(unitAmount) || unitAmount <= 0) {
    throw new ApiError(400, "Invalid order amount");
  }

  const stripe = getStripe();
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: env.STRIPE_CURRENCY,
          product_data: {
            name: listing.title,
            description: `Bechedaw.com Order #${String(order._id)}`,
            ...(listing.images?.[0] ? { images: [listing.images[0]] } : {}),
          },
          unit_amount: unitAmount,
        },
        quantity: 1,
      },
    ],
    metadata: {
      orderId: String(order._id),
      buyerId: String(order.buyerId),
      sellerId: String(order.sellerId),
      listingId: String(order.listingId),
    },
    success_url: `${env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.CLIENT_URL}/payment/cancel?orderId=${String(order._id)}`,
  }, { idempotencyKey: `checkout-${order._id}-${unitAmount}-${env.STRIPE_CURRENCY}` });

  // Use the session ID until Stripe assigns a payment intent.
  await getPaymentsCollection().updateOne(
    { "gatewayResponse.sessionId": session.id },
    { $setOnInsert: {
      transactionId: session.id, orderId: String(order._id), amount: order.amount,
      method: "stripe", status: "pending", createdAt: new Date(),
      gatewayResponse: { sessionId: session.id, currency: env.STRIPE_CURRENCY },
    } },
    { upsert: true }
  );
  return {
    sessionId: session.id,
    url: session.url,
  };
};

const fulfillPaidSession = async (session: Stripe.Checkout.Session) => {
  if (session.payment_status !== "paid") {
    throw new ApiError(400, "Payment has not been completed yet");
  }

  const orderId = session.metadata?.orderId;
  if (!orderId || !ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid or missing orderId in Stripe metadata");
  }

  const orderObjectId = new ObjectId(orderId);
  const orders = getOrdersCollection();
  const payments = getPaymentsCollection();
  const listings = getListingsCollection();

  const transactionId = typeof session.payment_intent === "string"
    ? session.payment_intent : session.payment_intent?.id;
  if (!transactionId || session.currency !== env.STRIPE_CURRENCY ||
      !session.amount_total || session.amount_total <= 0) {
    throw new ApiError(400, "Invalid Stripe payment details");
  }
  const amount = session.amount_total / 100;
  const payment: IPayment = {
    orderId, transactionId, amount, method: "stripe", status: "paid",
    gatewayResponse: {
      sessionId: session.id, paymentIntent: transactionId,
      paymentStatus: session.payment_status, currency: session.currency,
      amountTotal: session.amount_total,
    },
    createdAt: new Date(),
  };

  // The webhook and browser can arrive together. Commit all three records
  // together so a retried callback sees the payment before attempting a refund.
  const result = await getMongoClient().withSession((dbSession) =>
    dbSession.withTransaction(async () => {
      const opts = { session: dbSession };
      const order = await orders.findOne({ _id: orderObjectId }, opts);
      if (!order) throw new ApiError(404, "Order referenced by payment was not found");
      if (session.metadata?.buyerId !== String(order.buyerId) ||
          session.metadata.listingId !== String(order.listingId) ||
          session.metadata.sellerId !== String(order.sellerId)) {
        throw new ApiError(400, "Stripe metadata does not match this order");
      }
      const existing = await payments.findOne({ transactionId }, opts);
      if (existing) {
        if (String(existing.orderId) !== orderId) throw new ApiError(409, "Transaction mismatch");
        return { order, payment: existing, alreadyProcessed: true, refunded: existing.status === "refunded" };
      }
      const pending = order.status === "pending" && order.paymentStatus === "unpaid";
      const matchesAmount = Math.round(order.amount * 100) === session.amount_total;
      const now = new Date();
      const claimed = pending && matchesAmount && await listings.findOneAndUpdate(
        { _id: toObjectId(String(order.listingId), "listing ID"),
          status: { $in: ["approved", "active"] }, isDeleted: { $ne: true },
          price: order.amount },
        { $set: { status: "sold", updatedAt: now } }, opts
      );
      if (!claimed) return { order, payment: null, alreadyProcessed: false, refunded: true };

      const saved = await payments.findOneAndUpdate(
        { transactionId: session.id, orderId },
        { $set: payment },
        { ...opts, upsert: true, returnDocument: "after" }
      );
      if (!saved) throw new ApiError(409, "Payment could not be recorded");
      const updated = await orders.findOneAndUpdate(
        { _id: orderObjectId },
        { $set: { paymentStatus: "paid", status: "confirmed", updatedAt: now } },
        { ...opts, returnDocument: "after" }
      );
      if (!updated) throw new ApiError(409, "Order changed during payment");
      return { order: updated, payment: saved, alreadyProcessed: false, refunded: false };
    })
  );
  if (result.alreadyProcessed) return result;
  const { order } = result;
  const link = `/dashboard/user/orders/${orderId}`;
  if (result.refunded) {
    // External calls must stay outside the retryable MongoDB transaction.
    const refund = await getStripe().refunds.create(
      { payment_intent: transactionId }, { idempotencyKey: `unavailable-${transactionId}` }
    );
    const record: IPayment = {
      ...payment, status: "refunded",
      gatewayResponse: { ...payment.gatewayResponse, refundId: refund.id },
    };
    // A second charge must never overwrite an already confirmed order.
    const updated = await orders.findOneAndUpdate(
      { _id: orderObjectId, status: "pending", paymentStatus: "unpaid", amount },
      { $set: { paymentStatus: "refunded", status: "refunded", updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    try {
      await payments.updateOne(
        { transactionId: session.id, orderId },
        { $set: record },
        { upsert: true }
      );
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      return { ...result, alreadyProcessed: true, payment: await payments.findOne({ transactionId }) };
    }
    await notificationsService.createNotification({
      userId: String(order.buyerId), type: "order_status", title: "Payment Refunded",
      message: "This checkout could no longer be fulfilled. Your Stripe payment was refunded.", link,
    });
    return { ...result, payment: record, order: updated ?? order };
  }
  await notificationsService.createNotification({
    userId: String(order.buyerId), type: "payment_success", title: "Payment Confirmed",
    message: `Your payment of BDT ${order.amount} for order #${orderId.slice(-6)} succeeded.`, link,
  });
  return result;
};

const verifyCheckoutSession = async (sessionId: string, actor: IAuthUser) => {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  const orderId = session.metadata?.orderId;
  if (!orderId || !ObjectId.isValid(orderId)) {
    throw new ApiError(400, "Invalid Stripe session metadata");
  }

  const order = await getOrdersCollection().findOne({
    _id: new ObjectId(orderId),
  });
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (actor.role !== "admin" && String(order.buyerId) !== actor.id) {
    throw new ApiError(
      403,
      "Forbidden: you cannot verify payment for another user's order"
    );
  }

  return fulfillPaidSession(session);
};

const handleWebhook = async (rawBody: Buffer, signature: string | undefined) => {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new ApiError(
      503,
      "Stripe webhook secret is not configured. Please set STRIPE_WEBHOOK_SECRET."
    );
  }

  if (!signature) {
    throw new ApiError(400, "Missing stripe-signature header");
  }

  const stripe = getStripe();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Webhook signature verification failed";
    throw new ApiError(400, `Stripe Webhook Error: ${message}`);
  }

  if (event.type === "checkout.session.expired" ||
      event.type === "checkout.session.async_payment_failed") {
    const session = event.data.object;
    await getPaymentsCollection().updateOne(
      { transactionId: session.id, status: "pending" },
      { $set: { status: "failed", "gatewayResponse.reason": event.type } }
    );
  }
  if (event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status === "paid") {
      await fulfillPaidSession(session);
    }
  }

  return { received: true, type: event.type };
};

const getMyPayments = async (buyerId: string) => {
  const pipeline: Document[] = [
    {
      $addFields: {
        orderObjectId: {
          $convert: { input: "$orderId", to: "objectId", onError: null, onNull: null },
        },
      },
    },
    {
      $lookup: {
        from: "orders",
        localField: "orderObjectId",
        foreignField: "_id",
        as: "order",
      },
    },
    { $unwind: "$order" },
    { $match: { "order.buyerId": buyerId } },
    { $sort: { createdAt: -1 } },
    {
      $project: {
        orderObjectId: 0,
      },
    },
  ];

  return getPaymentsCollection().aggregate(pipeline).toArray();
};

const getAdminPayments = async (query: {
  status?: PaymentStatus;
  page: number;
  limit: number;
}) => {
  const matchStage: Document = query.status ? { status: query.status } : {};
  const skip = (query.page - 1) * query.limit;

  const pipeline: Document[] = [
    { $match: matchStage },
    { $sort: { createdAt: -1 } },
    {
      $facet: {
        data: [
          { $skip: skip },
          { $limit: query.limit },
          {
            $addFields: {
              orderObjectId: {
                $convert: { input: "$orderId", to: "objectId", onError: null, onNull: null },
              },
            },
          },
          {
            $lookup: {
              from: "orders",
              localField: "orderObjectId",
              foreignField: "_id",
              as: "order",
            },
          },
          { $unwind: { path: "$order", preserveNullAndEmptyArrays: true } },
          {
            $addFields: {
              buyerObjectId: {
                $convert: {
                  input: "$order.buyerId",
                  to: "objectId",
                  onError: null,
                  onNull: null,
                },
              },
              sellerObjectId: {
                $convert: {
                  input: "$order.sellerId",
                  to: "objectId",
                  onError: null,
                  onNull: null,
                },
              },
              listingObjectId: {
                $convert: {
                  input: "$order.listingId",
                  to: "objectId",
                  onError: null,
                  onNull: null,
                },
              },
            },
          },
          {
            $lookup: {
              from: "users",
              localField: "buyerObjectId",
              foreignField: "_id",
              pipeline: [{ $project: { _id: 1, name: 1, email: 1, profileImage: 1 } }],
              as: "buyer",
            },
          },
          {
            $lookup: {
              from: "users",
              localField: "sellerObjectId",
              foreignField: "_id",
              pipeline: [
                {
                  $project: {
                    _id: 1,
                    name: 1,
                    email: 1,
                    businessName: 1,
                    profileImage: 1,
                  },
                },
              ],
              as: "seller",
            },
          },
          {
            $lookup: {
              from: "listings",
              localField: "listingObjectId",
              foreignField: "_id",
              pipeline: [{ $project: { _id: 1, title: 1, price: 1, images: 1 } }],
              as: "listing",
            },
          },
          {
            $project: {
              _id: 1,
              orderId: 1,
              transactionId: 1,
              amount: 1,
              method: 1,
              status: 1,
              gatewayResponse: 1,
              createdAt: 1,
              order: 1,
              buyer: { $arrayElemAt: ["$buyer", 0] },
              seller: { $arrayElemAt: ["$seller", 0] },
              listing: { $arrayElemAt: ["$listing", 0] },
            },
          },
        ],
        totalCount: [{ $count: "count" }],
      },
    },
  ];

  const [result] = await getPaymentsCollection().aggregate(pipeline).toArray();

  const data = (result?.data ?? []) as Document[];
  const total = Number(result?.totalCount?.[0]?.count ?? 0);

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

const getMySalesPayments = async (sellerId: string) => {
  const pipeline: Document[] = [
    {
      $addFields: {
        orderObjectId: {
          $convert: { input: "$orderId", to: "objectId", onError: null, onNull: null },
        },
      },
    },
    {
      $lookup: {
        from: "orders",
        localField: "orderObjectId",
        foreignField: "_id",
        as: "order",
      },
    },
    { $unwind: "$order" },
    { $match: { "order.sellerId": sellerId } },
    { $sort: { createdAt: -1 } },
    {
      $project: {
        orderObjectId: 0,
      },
    },
  ];

  return getPaymentsCollection().aggregate(pipeline).toArray();
};

export const paymentsService = {
  createCheckoutSession,
  verifyCheckoutSession,
  handleWebhook,
  getMyPayments,
  getMySalesPayments,
  getAdminPayments,
};
