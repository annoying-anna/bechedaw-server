import { MongoServerError, type Document } from "mongodb";
import { getOrdersCollection, getReviewsCollection } from "../../config";
import { ApiError, toObjectId } from "../../utils";
import type { IReview } from "./reviews.interface";

const isDuplicateKeyError = (error: unknown): boolean =>
  error instanceof MongoServerError && error.code === 11000;

const createReview = async (
  reviewerId: string,
  payload: { orderId: string; rating: number; comment: string }
) => {
  const orderObjectId = toObjectId(payload.orderId, "order ID");
  const order = await getOrdersCollection().findOne({ _id: orderObjectId });

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (String(order.buyerId) !== reviewerId) {
    throw new ApiError(
      403,
      "Forbidden: you can only review orders you placed"
    );
  }

  if (order.status !== "delivered") {
    throw new ApiError(
      400,
      "You can only leave a review after the order has been delivered"
    );
  }

  const normalizedOrderId = String(order._id);
  const reviews = getReviewsCollection();

  const existing = await reviews.findOne({ orderId: normalizedOrderId });
  if (existing) {
    throw new ApiError(409, "A review has already been submitted for this order");
  }

  const doc: IReview = {
    orderId: normalizedOrderId,
    reviewerId,
    sellerId: String(order.sellerId),
    listingId: String(order.listingId),
    rating: payload.rating,
    comment: payload.comment,
    createdAt: new Date(),
  };

  try {
    const result = await reviews.insertOne(doc);
    return { ...doc, _id: result.insertedId };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new ApiError(
        409,
        "A review has already been submitted for this order"
      );
    }
    throw error;
  }
};

const getMyReviews = async (reviewerId: string) => {
  return getReviewsCollection()
    .find({ reviewerId })
    .sort({ createdAt: -1 })
    .toArray();
};

const getRatingSummary = async (match: Document) => {
  const [summary] = await getReviewsCollection()
    .aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          averageRating: { $avg: "$rating" },
          totalReviews: { $sum: 1 },
        },
      },
    ])
    .toArray();

  return {
    averageRating: summary?.averageRating
      ? Number(Number(summary.averageRating).toFixed(2))
      : 0,
    totalReviews: Number(summary?.totalReviews ?? 0),
  };
};

const getSellerReviews = async (sellerId: string) => {
  const [reviews, summary] = await Promise.all([
    getReviewsCollection()
      .find({ sellerId })
      .sort({ createdAt: -1 })
      .toArray(),
    getRatingSummary({ sellerId }),
  ]);

  return {
    ...summary,
    reviews,
  };
};

const getListingReviews = async (listingId: string) => {
  const [reviews, summary] = await Promise.all([
    getReviewsCollection()
      .find({ listingId })
      .sort({ createdAt: -1 })
      .toArray(),
    getRatingSummary({ listingId }),
  ]);

  return {
    ...summary,
    reviews,
  };
};

const getAdminReviews = async (page = 1, limit = 20) => {
  const reviews = getReviewsCollection();
  const skip = (page - 1) * limit;

  const [data, total] = await Promise.all([
    reviews.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    reviews.countDocuments({}),
  ]);

  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

const deleteReview = async (id: string) => {
  const objectId = toObjectId(id, "review ID");
  const deleted = await getReviewsCollection().findOneAndDelete({
    _id: objectId,
  });

  if (!deleted) {
    throw new ApiError(404, "Review not found");
  }

  return deleted;
};

const getTestimonials = async (limit = 6) => {
  const safeLimit = Math.min(Math.max(limit, 1), 12);

  return getReviewsCollection()
    .aggregate([
      { $match: { rating: { $gte: 4 } } },
      { $sort: { createdAt: -1 } },
      { $limit: safeLimit },
      {
        $addFields: {
          reviewerObjectId: {
            $convert: {
              input: "$reviewerId",
              to: "objectId",
              onError: null,
              onNull: null,
            },
          },
          listingObjectId: {
            $convert: {
              input: "$listingId",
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
          localField: "reviewerObjectId",
          foreignField: "_id",
          pipeline: [{ $project: { _id: 1, name: 1, profileImage: 1 } }],
          as: "reviewer",
        },
      },
      {
        $lookup: {
          from: "listings",
          localField: "listingObjectId",
          foreignField: "_id",
          pipeline: [
            {
              $project: {
                _id: 1,
                title: 1,
                image: { $arrayElemAt: ["$images", 0] },
              },
            },
          ],
          as: "listing",
        },
      },
      {
        $project: {
          _id: 1,
          rating: 1,
          comment: 1,
          createdAt: 1,
          reviewer: { $arrayElemAt: ["$reviewer", 0] },
          listing: { $arrayElemAt: ["$listing", 0] },
        },
      },
    ])
    .toArray();
};

export const reviewsService = {
  createReview,
  getMyReviews,
  getSellerReviews,
  getListingReviews,
  getTestimonials,
  getAdminReviews,
  deleteReview,
};
