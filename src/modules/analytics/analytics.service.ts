import { type Document } from "mongodb";
import {
  getListingsCollection,
  getOrdersCollection,
  getReviewsCollection,
  getSellerApplicationsCollection,
  getUsersCollection,
} from "../../config";
import { buildIdOrConditions } from "../../utils";

const getUserAnalytics = async (userId: string) => {
  const [ordersAgg, userAgg, reviewsAgg] = await Promise.all([
    getOrdersCollection()
      .aggregate([
        { $match: { buyerId: userId } },
        {
          $facet: {
            summary: [
              {
                $group: {
                  _id: null,
                  totalOrders: { $sum: 1 },
                  totalAmountSpent: {
                    $sum: {
                      $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
                    },
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  totalOrders: 1,
                  totalAmountSpent: 1,
                },
              },
            ],
            recentOrders: [
              { $sort: { createdAt: -1 } },
              { $limit: 5 },
              {
                $addFields: {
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
                  from: "listings",
                  localField: "listingObjectId",
                  foreignField: "_id",
                  pipeline: [
                    { $project: { _id: 1, title: 1, price: 1, images: 1 } },
                  ],
                  as: "listing",
                },
              },
              {
                $project: {
                  _id: 1,
                  listingId: 1,
                  sellerId: 1,
                  amount: 1,
                  status: 1,
                  paymentStatus: 1,
                  createdAt: 1,
                  listing: { $arrayElemAt: ["$listing", 0] },
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    getUsersCollection()
      .aggregate([
        { $match: buildIdOrConditions(userId) },
        {
          $project: {
            _id: 0,
            wishlistCount: { $size: { $ifNull: ["$wishlist", []] } },
          },
        },
      ])
      .toArray(),
    getReviewsCollection()
      .aggregate([
        { $match: { reviewerId: userId } },
        { $sort: { createdAt: -1 } },
        { $limit: 5 },
        {
          $addFields: {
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
            from: "listings",
            localField: "listingObjectId",
            foreignField: "_id",
            pipeline: [{ $project: { _id: 1, title: 1, images: 1 } }],
            as: "listing",
          },
        },
        {
          $project: {
            _id: 1,
            orderId: 1,
            listingId: 1,
            sellerId: 1,
            rating: 1,
            comment: 1,
            createdAt: 1,
            listing: { $arrayElemAt: ["$listing", 0] },
          },
        },
      ])
      .toArray(),
  ]);

  const orderSummary = ordersAgg[0]?.summary?.[0] ?? {
    totalOrders: 0,
    totalAmountSpent: 0,
  };

  return {
    totalOrders: Number(orderSummary.totalOrders ?? 0),
    totalAmountSpent: Number(orderSummary.totalAmountSpent ?? 0),
    wishlistCount: Number(userAgg[0]?.wishlistCount ?? 0),
    recentOrders: ordersAgg[0]?.recentOrders ?? [],
    recentReviews: reviewsAgg,
  };
};

const getSellerAnalytics = async (sellerId: string) => {
  const [listingsAgg, ordersAgg] = await Promise.all([
    getListingsCollection()
      .aggregate([
        { $match: { sellerId, isDeleted: { $ne: true } } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
        {
          $group: {
            _id: null,
            totalListings: { $sum: "$count" },
            breakdown: {
              $push: {
                status: "$_id",
                count: "$count",
              },
            },
          },
        },
        {
          $project: {
            _id: 0,
            totalListings: 1,
            active: {
              $sum: {
                $map: {
                  input: "$breakdown",
                  as: "item",
                  in: {
                    $cond: [
                      { $in: ["$$item.status", ["active", "approved"]] },
                      "$$item.count",
                      0,
                    ],
                  },
                },
              },
            },
            pending: {
              $sum: {
                $map: {
                  input: "$breakdown",
                  as: "item",
                  in: {
                    $cond: [
                      { $eq: ["$$item.status", "pending"] },
                      "$$item.count",
                      0,
                    ],
                  },
                },
              },
            },
            sold: {
              $sum: {
                $map: {
                  input: "$breakdown",
                  as: "item",
                  in: {
                    $cond: [
                      { $eq: ["$$item.status", "sold"] },
                      "$$item.count",
                      0,
                    ],
                  },
                },
              },
            },
            rejected: {
              $sum: {
                $map: {
                  input: "$breakdown",
                  as: "item",
                  in: {
                    $cond: [
                      { $eq: ["$$item.status", "rejected"] },
                      "$$item.count",
                      0,
                    ],
                  },
                },
              },
            },
          },
        },
      ])
      .toArray(),
    getOrdersCollection()
      .aggregate([
        { $match: { sellerId } },
        {
          $facet: {
            summary: [
              {
                $group: {
                  _id: null,
                  totalOrdersReceived: { $sum: 1 },
                  totalSalesRevenue: {
                    $sum: {
                      $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
                    },
                  },
                  pendingShipments: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $eq: ["$paymentStatus", "paid"] },
                            { $eq: ["$status", "confirmed"] },
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  totalOrdersReceived: 1,
                  totalSalesRevenue: 1,
                  pendingShipments: 1,
                },
              },
            ],
            monthlyRevenueTrend: [
              { $match: { paymentStatus: "paid" } },
              {
                $group: {
                  _id: {
                    year: { $year: "$createdAt" },
                    month: { $month: "$createdAt" },
                  },
                  revenue: { $sum: "$amount" },
                  orders: { $sum: 1 },
                },
              },
              { $sort: { "_id.year": 1, "_id.month": 1 } },
              {
                $project: {
                  _id: 0,
                  year: "$_id.year",
                  month: "$_id.month",
                  period: {
                    $concat: [
                      { $toString: "$_id.year" },
                      "-",
                      {
                        $cond: [
                          { $lt: ["$_id.month", 10] },
                          { $concat: ["0", { $toString: "$_id.month" }] },
                          { $toString: "$_id.month" },
                        ],
                      },
                    ],
                  },
                  revenue: 1,
                  orders: 1,
                },
              },
            ],
            recentOrders: [
              { $sort: { createdAt: -1 } },
              { $limit: 5 },
              {
                $addFields: {
                  listingObjectId: {
                    $convert: {
                      input: "$listingId",
                      to: "objectId",
                      onError: null,
                      onNull: null,
                    },
                  },
                  buyerObjectId: {
                    $convert: {
                      input: "$buyerId",
                      to: "objectId",
                      onError: null,
                      onNull: null,
                    },
                  },
                },
              },
              {
                $lookup: {
                  from: "listings",
                  localField: "listingObjectId",
                  foreignField: "_id",
                  pipeline: [{ $project: { _id: 1, title: 1, images: 1 } }],
                  as: "listing",
                },
              },
              {
                $lookup: {
                  from: "users",
                  localField: "buyerObjectId",
                  foreignField: "_id",
                  pipeline: [{ $project: { _id: 1, name: 1, email: 1 } }],
                  as: "buyer",
                },
              },
              {
                $project: {
                  _id: 1,
                  listingId: 1,
                  buyerId: 1,
                  amount: 1,
                  status: 1,
                  paymentStatus: 1,
                  createdAt: 1,
                  listing: { $arrayElemAt: ["$listing", 0] },
                  buyer: { $arrayElemAt: ["$buyer", 0] },
                },
              },
            ],
          },
        },
      ])
      .toArray(),
  ]);

  const listingStats = listingsAgg[0] ?? {
    totalListings: 0,
    active: 0,
    pending: 0,
    sold: 0,
    rejected: 0,
  };

  const orderSummary = ordersAgg[0]?.summary?.[0] ?? {
    totalOrdersReceived: 0,
    totalSalesRevenue: 0,
    pendingShipments: 0,
  };

  return {
    listings: {
      total: Number(listingStats.totalListings ?? 0),
      active: Number(listingStats.active ?? 0),
      pending: Number(listingStats.pending ?? 0),
      sold: Number(listingStats.sold ?? 0),
      rejected: Number(listingStats.rejected ?? 0),
    },
    totalOrdersReceived: Number(orderSummary.totalOrdersReceived ?? 0),
    totalSalesRevenue: Number(orderSummary.totalSalesRevenue ?? 0),
    pendingShipments: Number(orderSummary.pendingShipments ?? 0),
    monthlyRevenueTrend: ordersAgg[0]?.monthlyRevenueTrend ?? [],
    recentOrders: ordersAgg[0]?.recentOrders ?? [],
  };
};

const monthPeriodProject = (yearPath: string, monthPath: string): Document => ({
  $concat: [
    { $toString: yearPath },
    "-",
    {
      $cond: [
        { $lt: [monthPath, 10] },
        { $concat: ["0", { $toString: monthPath }] },
        { $toString: monthPath },
      ],
    },
  ],
});

const getAdminAnalytics = async () => {
  const [usersAgg, listingsAgg, ordersAgg, sellerAppsAgg] = await Promise.all([
    getUsersCollection()
      .aggregate([
        {
          $group: {
            _id: null,
            totalAccounts: { $sum: 1 },
            totalUsers: {
              $sum: { $cond: [{ $eq: ["$role", "user"] }, 1, 0] },
            },
            totalSellers: {
              $sum: { $cond: [{ $eq: ["$role", "seller"] }, 1, 0] },
            },
            pendingSellers: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$role", "seller"] },
                      { $eq: ["$sellerStatus", "pending"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            approvedSellers: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$role", "seller"] },
                      { $eq: ["$sellerStatus", "approved"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            rejectedSellers: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$role", "seller"] },
                      { $eq: ["$sellerStatus", "rejected"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            bannedUsers: {
              $sum: { $cond: [{ $eq: ["$isBanned", true] }, 1, 0] },
            },
          },
        },
        { $project: { _id: 0 } },
      ])
      .toArray(),
    getListingsCollection()
      .aggregate([
        { $match: { isDeleted: { $ne: true } } },
        {
          $facet: {
            byStatus: [
              {
                $group: {
                  _id: "$status",
                  count: { $sum: 1 },
                },
              },
              {
                $group: {
                  _id: null,
                  total: { $sum: "$count" },
                  breakdown: { $push: { status: "$_id", count: "$count" } },
                },
              },
              {
                $project: {
                  _id: 0,
                  total: 1,
                  active: {
                    $sum: {
                      $map: {
                        input: "$breakdown",
                        as: "item",
                        in: {
                          $cond: [
                            { $in: ["$$item.status", ["active", "approved"]] },
                            "$$item.count",
                            0,
                          ],
                        },
                      },
                    },
                  },
                  pending: {
                    $sum: {
                      $map: {
                        input: "$breakdown",
                        as: "item",
                        in: {
                          $cond: [
                            { $eq: ["$$item.status", "pending"] },
                            "$$item.count",
                            0,
                          ],
                        },
                      },
                    },
                  },
                  sold: {
                    $sum: {
                      $map: {
                        input: "$breakdown",
                        as: "item",
                        in: {
                          $cond: [
                            { $eq: ["$$item.status", "sold"] },
                            "$$item.count",
                            0,
                          ],
                        },
                      },
                    },
                  },
                  rejected: {
                    $sum: {
                      $map: {
                        input: "$breakdown",
                        as: "item",
                        in: {
                          $cond: [
                            { $eq: ["$$item.status", "rejected"] },
                            "$$item.count",
                            0,
                          ],
                        },
                      },
                    },
                  },
                },
              },
            ],
            monthlyListingTrends: [
              {
                $group: {
                  _id: {
                    year: { $year: "$createdAt" },
                    month: { $month: "$createdAt" },
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { "_id.year": 1, "_id.month": 1 } },
              {
                $project: {
                  _id: 0,
                  year: "$_id.year",
                  month: "$_id.month",
                  period: monthPeriodProject("$_id.year", "$_id.month"),
                  count: 1,
                },
              },
            ],
            popularCategories: [
              {
                $addFields: {
                  categoryObjectId: {
                    $convert: {
                      input: "$categoryId",
                      to: "objectId",
                      onError: null,
                      onNull: null,
                    },
                  },
                },
              },
              {
                $group: {
                  _id: "$categoryObjectId",
                  listingCount: { $sum: 1 },
                },
              },
              { $sort: { listingCount: -1 } },
              { $limit: 8 },
              {
                $lookup: {
                  from: "categories",
                  localField: "_id",
                  foreignField: "_id",
                  pipeline: [{ $project: { _id: 1, name: 1, image: 1 } }],
                  as: "category",
                },
              },
              {
                $project: {
                  _id: 0,
                  categoryId: "$_id",
                  categoryName: {
                    $ifNull: [
                      { $arrayElemAt: ["$category.name", 0] },
                      "Uncategorized",
                    ],
                  },
                  listingCount: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    getOrdersCollection()
      .aggregate([
        {
          $facet: {
            summary: [
              {
                $group: {
                  _id: null,
                  totalOrders: { $sum: 1 },
                  paidOrders: {
                    $sum: {
                      $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0],
                    },
                  },
                  totalRevenue: {
                    $sum: {
                      $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
                    },
                  },
                  pendingOrders: {
                    $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] },
                  },
                  deliveredOrders: {
                    $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] },
                  },
                  refundedOrders: {
                    $sum: { $cond: [{ $eq: ["$status", "refunded"] }, 1, 0] },
                  },
                },
              },
              { $project: { _id: 0 } },
            ],
            monthlyOrderTrends: [
              {
                $group: {
                  _id: {
                    year: { $year: "$createdAt" },
                    month: { $month: "$createdAt" },
                  },
                  orders: { $sum: 1 },
                  revenue: {
                    $sum: {
                      $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
                    },
                  },
                },
              },
              { $sort: { "_id.year": 1, "_id.month": 1 } },
              {
                $project: {
                  _id: 0,
                  year: "$_id.year",
                  month: "$_id.month",
                  period: monthPeriodProject("$_id.year", "$_id.month"),
                  orders: 1,
                  revenue: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    getSellerApplicationsCollection()
      .aggregate([
        {
          $facet: {
            statusCounts: [
              {
                $group: {
                  _id: "$status",
                  count: { $sum: 1 },
                },
              },
              {
                $group: {
                  _id: null,
                  total: { $sum: "$count" },
                  breakdown: { $push: { status: "$_id", count: "$count" } },
                },
              },
              {
                $project: {
                  _id: 0,
                  total: 1,
                  pending: {
                    $sum: {
                      $map: {
                        input: "$breakdown",
                        as: "item",
                        in: {
                          $cond: [
                            { $eq: ["$$item.status", "pending"] },
                            "$$item.count",
                            0,
                          ],
                        },
                      },
                    },
                  },
                  approved: {
                    $sum: {
                      $map: {
                        input: "$breakdown",
                        as: "item",
                        in: {
                          $cond: [
                            { $eq: ["$$item.status", "approved"] },
                            "$$item.count",
                            0,
                          ],
                        },
                      },
                    },
                  },
                  rejected: {
                    $sum: {
                      $map: {
                        input: "$breakdown",
                        as: "item",
                        in: {
                          $cond: [
                            { $eq: ["$$item.status", "rejected"] },
                            "$$item.count",
                            0,
                          ],
                        },
                      },
                    },
                  },
                },
              },
            ],
            approvalTrends: [
              {
                $group: {
                  _id: {
                    year: { $year: "$createdAt" },
                    month: { $month: "$createdAt" },
                    status: "$status",
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { "_id.year": 1, "_id.month": 1 } },
              {
                $project: {
                  _id: 0,
                  year: "$_id.year",
                  month: "$_id.month",
                  period: monthPeriodProject("$_id.year", "$_id.month"),
                  status: "$_id.status",
                  count: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
  ]);

  const userCounts = usersAgg[0] ?? {
    totalAccounts: 0,
    totalUsers: 0,
    totalSellers: 0,
    pendingSellers: 0,
    approvedSellers: 0,
    rejectedSellers: 0,
    bannedUsers: 0,
  };

  const listingStatus = listingsAgg[0]?.byStatus?.[0] ?? {
    total: 0,
    active: 0,
    pending: 0,
    sold: 0,
    rejected: 0,
  };

  const orderSummary = ordersAgg[0]?.summary?.[0] ?? {
    totalOrders: 0,
    paidOrders: 0,
    totalRevenue: 0,
    pendingOrders: 0,
    deliveredOrders: 0,
    refundedOrders: 0,
  };

  const sellerAppCounts = sellerAppsAgg[0]?.statusCounts?.[0] ?? {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
  };

  return {
    users: userCounts,
    listings: listingStatus,
    orders: orderSummary,
    totalRevenue: Number(orderSummary.totalRevenue ?? 0),
    monthlyListingTrends: listingsAgg[0]?.monthlyListingTrends ?? [],
    monthlyOrderTrends: ordersAgg[0]?.monthlyOrderTrends ?? [],
    popularCategories: listingsAgg[0]?.popularCategories ?? [],
    sellerApplications: {
      counts: sellerAppCounts,
      approvalTrends: sellerAppsAgg[0]?.approvalTrends ?? [],
    },
  };
};

const getPublicStats = async () => {
  const [totalListings, totalSellers, completedOrders] = await Promise.all([
    getListingsCollection().countDocuments({
      status: { $in: ["approved", "active", "sold"] },
      isDeleted: { $ne: true },
    }),
    getUsersCollection().countDocuments({
      role: "seller",
      sellerStatus: "approved",
      isBanned: { $ne: true },
    }),
    getOrdersCollection().countDocuments({
      status: "delivered",
    }),
  ]);

  return {
    totalListings,
    totalSellers,
    completedOrders,
  };
};

export const analyticsService = {
  getPublicStats,
  getUserAnalytics,
  getSellerAnalytics,
  getAdminAnalytics,
};
