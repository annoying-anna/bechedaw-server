import { MongoServerError, ObjectId, type Document } from "mongodb";
import type Stripe from "stripe";
import {
  env,
  getListingsCollection,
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

  if (order.paymentStatus === "paid") {
    throw new ApiError(409, "This order has already been paid");
  }

  const listingObjectId = toObjectId(String(order.listingId), "listing ID");
  const listing = await getListingsCollection().findOne({
    _id: listingObjectId,
    isDeleted: { $ne: true },
  });

  if (!listing) {
    throw new ApiError(404, "Associated listing no longer exists");
  }

  if (listing.status === "sold") {
    throw new ApiError(409, "This listing has already been sold");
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
  });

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

  const order = await orders.findOne({ _id: orderObjectId });
  if (!order) {
    throw new ApiError(404, "Order referenced by payment was not found");
  }

  if (order.status === "cancelled" || order.status === "refunded") {
    throw new ApiError(
      400,
      `Cannot apply payment to a ${order.status} order`
    );
  }

  const transactionId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.id;

  const existingByTx = await payments.findOne({ transactionId });
  if (existingByTx) {
    return {
      alreadyProcessed: true,
      payment: existingByTx,
      order,
    };
  }

  const existingPaidForOrder = await payments.findOne({
    orderId: String(order._id),
    status: "paid",
  });
  if (existingPaidForOrder || order.paymentStatus === "paid") {
    return {
      alreadyProcessed: true,
      payment: existingPaidForOrder,
      order,
    };
  }

  const now = new Date();
  const paymentIntentId =
    typeof session.payment_intent === "string" ? session.payment_intent : null;

  // Atomically claim the listing as sold before finalizing the payment
  const listingId = String(order.listingId);
  const claimedListing = ObjectId.isValid(listingId)
    ? await listings.findOneAndUpdate(
        { _id: new ObjectId(listingId), status: { $ne: "sold" } },
        { $set: { status: "sold", updatedAt: now } },
        { returnDocument: "after" }
      )
    : null;

  if (!claimedListing) {
    // Listing was already sold to someone else — refund automatically
    let refundId: string | null = null;
    if (paymentIntentId) {
      const stripe = getStripe();
      const refund = await stripe.refunds.create({
        payment_intent: paymentIntentId,
      });
      refundId = refund.id;
    }

    const refundDoc: IPayment = {
      orderId: String(order._id),
      transactionId,
      amount: order.amount,
      method: "stripe",
      status: "refunded",
      gatewayResponse: {
        sessionId: session.id,
        paymentStatus: session.payment_status,
        paymentIntent: paymentIntentId,
        refundId,
        reason: "listing_already_sold",
        currency: session.currency,
        amountTotal: session.amount_total,
      },
      createdAt: now,
    };

    let refundedPaymentId: ObjectId | string | undefined;
    try {
      const inserted = await payments.insertOne(refundDoc);
      refundedPaymentId = inserted.insertedId;
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
    }

    const refundedOrder = await orders.findOneAndUpdate(
      { _id: orderObjectId },
      {
        $set: {
          paymentStatus: "refunded",
          status: "refunded",
          updatedAt: now,
        },
      },
      { returnDocument: "after" }
    );

    await notificationsService.createNotification({
      userId: String(order.buyerId),
      type: "order_status",
      title: "Payment Refunded",
      message:
        "This item was sold just before your payment completed. Your payment has been automatically refunded.",
      link: `/dashboard/user/orders/${String(order._id)}`,
    });

    return {
      alreadyProcessed: false,
      refunded: true,
      payment: { ...refundDoc, _id: refundedPaymentId },
      order: refundedOrder ?? order,
    };
  }

  const paymentDoc: IPayment = {
    orderId: String(order._id),
    transactionId,
    amount: order.amount,
    method: "stripe",
    status: "paid",
    gatewayResponse: {
      sessionId: session.id,
      paymentStatus: session.payment_status,
      paymentIntent: paymentIntentId,
      currency: session.currency,
      amountTotal: session.amount_total,
    },
    createdAt: now,
  };

  let insertedId: ObjectId | string | undefined;
  try {
    const insertResult = await payments.insertOne(paymentDoc);
    insertedId = insertResult.insertedId;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const existing = await payments.findOne({ transactionId });
      return {
        alreadyProcessed: true,
        payment: existing,
        order,
      };
    }
    throw error;
  }

  const updatedOrder = await orders.findOneAndUpdate(
    { _id: orderObjectId },
    {
      $set: {
        paymentStatus: "paid",
        status: "confirmed",
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );

  await notificationsService.createNotification({
    userId: String(order.buyerId),
    type: "payment_success",
    title: "Payment Confirmed",
    message: `Your payment of BDT ${order.amount} for order #${String(order._id).slice(-6)} succeeded.`,
    link: `/dashboard/user/orders/${String(order._id)}`,
  });

  return {
    alreadyProcessed: false,
    refunded: false,
    payment: { ...paymentDoc, _id: insertedId },
    order: updatedOrder ?? order,
  };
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

  if (event.type === "checkout.session.completed") {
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
