import { ObjectId } from "mongodb";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/app";
import * as dbConfig from "../src/config/db";
import { env } from "../src/config/env";
import { requireApprovedSeller, requireRole } from "../src/middlewares/auth";
import { listingsService } from "../src/modules/listings/listings.service";
import { ordersService } from "../src/modules/orders/orders.service";
import { reviewsService } from "../src/modules/reviews/reviews.service";

describe("Bechedaw Server API (isolated unit & supertest suite)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("1. GET /api/health returns 200 with status, uptime, db, and timestamp", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      status: "ok",
      db: "disconnected",
    });
    expect(typeof res.body.data.uptime).toBe("number");
    expect(typeof res.body.data.timestamp).toBe("string");
  });

  it("2. Unknown route returns 404 JSON error", async () => {
    const res = await request(app).get("/api/unknown-route-xyz");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it("3. Protected GET /api/users/me returns 401 when unauthenticated", async () => {
    const res = await request(app).get("/api/users/me");
    expect(res.status).toBe(401);
  });

  it("4. Protected GET /api/orders/my-orders returns 401 when unauthenticated", async () => {
    const res = await request(app).get("/api/orders/my-orders");
    expect(res.status).toBe(401);
  });

  it("5. Protected GET /api/analytics/admin returns 401 when unauthenticated", async () => {
    const res = await request(app).get("/api/analytics/admin");
    expect(res.status).toBe(401);
  });

  it("6. requireRole('admin') returns 403 for non-admin users", async () => {
    const mw = requireRole("admin");
    const status = await new Promise<number>((resolve) => {
      mw(
        {
          user: {
            id: "u1",
            email: "buyer@bechedaw.com",
            role: "user",
            sellerStatus: null,
            isBanned: false,
          },
        } as never,
        {} as never,
        (err?: unknown) =>
          resolve((err as { statusCode?: number } | undefined)?.statusCode ?? 200)
      );
    });
    expect(status).toBe(403);
  });

  it("7. requireApprovedSeller returns 403 for pending sellers", async () => {
    const status = await new Promise<number>((resolve) => {
      requireApprovedSeller(
        {
          user: {
            id: "s1",
            email: "pending@bechedaw.com",
            role: "seller",
            sellerStatus: "pending",
            isBanned: false,
          },
        } as never,
        {} as never,
        (err?: unknown) =>
          resolve((err as { statusCode?: number } | undefined)?.statusCode ?? 200)
      );
    });
    expect(status).toBe(403);
  });

  it("8. GET /api/listings forwards search/filter/sort/pagination params to MongoDB query", async () => {
    const toArray = vi.fn().mockResolvedValue([
      {
        _id: new ObjectId(),
        title: "iPhone 13",
        price: 45000,
        condition: "like-new",
        location: "Dhaka",
        status: "approved",
      },
    ]);
    const limit = vi.fn().mockReturnValue({ toArray });
    const skip = vi.fn().mockReturnValue({ limit });
    const sort = vi.fn().mockReturnValue({ skip });
    const find = vi.fn().mockReturnValue({ sort });
    const countDocuments = vi.fn().mockResolvedValue(1);

    vi.spyOn(dbConfig, "getListingsCollection").mockReturnValue({
      find,
      countDocuments,
    } as never);

    const res = await request(app).get(
      "/api/listings?search=iPhone&minPrice=10000&maxPrice=50000&condition=like-new&location=Dhaka&sort=price_asc&page=2&limit=6"
    );

    expect(res.status).toBe(200);
    expect(res.body.meta).toEqual({
      page: 2,
      limit: 6,
      total: 1,
      totalPages: 1,
    });
    expect(sort).toHaveBeenCalledWith({ price: 1, createdAt: -1 });
    expect(skip).toHaveBeenCalledWith(6);
    expect(limit).toHaveBeenCalledWith(6);
    expect(find).toHaveBeenCalledTimes(1);
  });

  it("9. listingsService.queryListings returns empty paginated meta when unknown category slug is passed", async () => {
    vi.spyOn(dbConfig, "getCategoriesCollection").mockReturnValue({
      find: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    } as never);

    const result = await listingsService.queryListings({
      category: "nonexistent-category",
      sort: "newest",
      page: 1,
      limit: 12,
    });

    expect(result.data).toEqual([]);
    expect(result.meta).toEqual({
      page: 1,
      limit: 12,
      total: 0,
      totalPages: 1,
    });
  });

  it("10. ordersService.createOrder derives price and sellerId strictly from DB listing", async () => {
    const listingId = new ObjectId();
    const insertOne = vi
      .fn()
      .mockResolvedValue({ insertedId: new ObjectId() });

    vi.spyOn(dbConfig, "getListingsCollection").mockReturnValue({
      findOne: vi.fn().mockResolvedValue({
        _id: listingId,
        title: "MacBook Air M1",
        price: 74000,
        sellerId: "seller-db-id",
        status: "approved",
      }),
    } as never);

    vi.spyOn(dbConfig, "getOrdersCollection").mockReturnValue({
      findOneAndUpdate: vi.fn().mockResolvedValue(null),
      insertOne,
    } as never);

    vi.spyOn(dbConfig, "getNotificationsCollection").mockReturnValue({
      insertOne: vi.fn().mockResolvedValue({ insertedId: new ObjectId() }),
    } as never);

    const order = await ordersService.createOrder("buyer-1", {
      listingId: String(listingId),
      shippingAddress: "House 24, Banani, Dhaka",
    });

    expect(order.amount).toBe(74000);
    expect(order.sellerId).toBe("seller-db-id");
    expect(order.status).toBe("pending");
    expect(order.paymentStatus).toBe("unpaid");
  });

  it("11. reviewsService.createReview throws 409 Conflict for duplicate orderId review", async () => {
    const orderId = new ObjectId();

    vi.spyOn(dbConfig, "getOrdersCollection").mockReturnValue({
      findOne: vi.fn().mockResolvedValue({
        _id: orderId,
        buyerId: "buyer-1",
        sellerId: "seller-1",
        listingId: "listing-1",
        status: "delivered",
      }),
    } as never);

    vi.spyOn(dbConfig, "getReviewsCollection").mockReturnValue({
      findOne: vi.fn().mockResolvedValue({
        _id: new ObjectId(),
        orderId: String(orderId),
        rating: 5,
      }),
    } as never);

    await expect(
      reviewsService.createReview("buyer-1", {
        orderId: String(orderId),
        rating: 5,
        comment: "Duplicate attempt",
      })
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("12. POST /api/ai/assistant validates empty prompt (400) and missing GEMINI_API_KEY (503)", async () => {
    const prevKey = env.GEMINI_API_KEY;
    (env as { GEMINI_API_KEY: string }).GEMINI_API_KEY = "";

    try {
      const badRes = await request(app)
        .post("/api/ai/assistant")
        .send({ message: "   " });
      expect(badRes.status).toBe(400);

      const missingKeyRes = await request(app)
        .post("/api/ai/assistant")
        .send({ message: "Used iPhone under 30000 BDT in Dhaka" });
      expect(missingKeyRes.status).toBe(503);
    } finally {
      (env as { GEMINI_API_KEY: string }).GEMINI_API_KEY = prevKey;
    }
  });

  it("13. ordersService.updateOrderStatus skips Stripe refund for pi_seed_ transactions and updates DB statuses", async () => {
    const orderId = new ObjectId();
    const orderFindOneAndUpdate = vi.fn().mockResolvedValue({
      _id: orderId,
      buyerId: "buyer-1",
      sellerId: "seller-1",
      listingId: "listing-1",
      status: "refunded",
      paymentStatus: "refunded",
    });
    const paymentUpdateMany = vi.fn().mockResolvedValue({ modifiedCount: 1 });

    vi.spyOn(dbConfig, "getOrdersCollection").mockReturnValue({
      findOne: vi.fn().mockResolvedValue({
        _id: orderId,
        buyerId: "buyer-1",
        sellerId: "seller-1",
        listingId: "listing-1",
        status: "delivered",
        paymentStatus: "paid",
      }),
      findOneAndUpdate: orderFindOneAndUpdate,
    } as never);

    vi.spyOn(dbConfig, "getPaymentsCollection").mockReturnValue({
      findOne: vi.fn().mockResolvedValue({
        _id: new ObjectId(),
        orderId: String(orderId),
        transactionId: "pi_seed_1",
        status: "paid",
        gatewayResponse: { paymentIntent: "pi_seed_1" },
      }),
      updateMany: paymentUpdateMany,
    } as never);

    vi.spyOn(dbConfig, "getNotificationsCollection").mockReturnValue({
      insertOne: vi.fn().mockResolvedValue({ insertedId: new ObjectId() }),
    } as never);

    const updated = await ordersService.updateOrderStatus(
      String(orderId),
      { id: "admin-1", email: "admin@bechedaw.com", role: "admin" },
      "refunded"
    );

    expect(updated.status).toBe("refunded");
    expect(updated.paymentStatus).toBe("refunded");
    expect(orderFindOneAndUpdate).toHaveBeenCalledWith(
      { _id: orderId, status: "delivered", paymentStatus: "paid" },
      { $set: expect.objectContaining({ status: "refunded", paymentStatus: "refunded" }) },
      { returnDocument: "after" }
    );
    expect(paymentUpdateMany).toHaveBeenCalledWith(
      { orderId: String(orderId), status: "paid" },
      { $set: { status: "refunded" } }
    );
  });
});
