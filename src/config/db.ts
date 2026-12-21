import { Collection, Db, MongoClient } from "mongodb";
import type { ICategory } from "../modules/categories/categories.interface";
import type { IListing } from "../modules/listings/listings.interface";
import type { INotification } from "../modules/notifications/notifications.interface";
import type { IOrder } from "../modules/orders/orders.interface";
import type { IPayment } from "../modules/payments/payments.interface";
import type { IReview } from "../modules/reviews/reviews.interface";
import type { ISellerApplication } from "../modules/sellerApplications/sellerApplications.interface";
import type { IUser } from "../modules/users/users.interface";
import { env } from "./env";

let client: MongoClient | null = null;
let database: Db | null = null;

export const ensureIndexes = async (db: Db): Promise<void> => {
  await Promise.all([
    // users
    db.collection("users").createIndex({ email: 1 }, { unique: true, name: "users_email_unique" }),
    db.collection("users").createIndex({ role: 1, sellerStatus: 1 }, { name: "users_role_seller_status" }),

    // categories
    db.collection("categories").createIndex({ name: 1 }, { unique: true, name: "categories_name_unique" }),
    db.collection("categories").createIndex({ isActive: 1 }, { name: "categories_is_active" }),

    // listings (search, filter, sort)
    db.collection("listings").createIndex(
      { title: "text", description: "text" },
      { name: "listings_text_search" }
    ),
    db.collection("listings").createIndex(
      { status: 1, categoryId: 1, price: 1 },
      { name: "listings_status_category_price" }
    ),
    db.collection("listings").createIndex(
      { status: 1, condition: 1, location: 1 },
      { name: "listings_status_condition_location" }
    ),
    db.collection("listings").createIndex({ sellerId: 1, status: 1 }, { name: "listings_seller_status" }),
    db.collection("listings").createIndex({ isFeatured: 1, status: 1 }, { name: "listings_featured_status" }),
    db.collection("listings").createIndex({ views: -1 }, { name: "listings_views_desc" }),
    db.collection("listings").createIndex({ createdAt: -1 }, { name: "listings_created_at_desc" }),

    // orders
    db.collection("orders").createIndex({ buyerId: 1, createdAt: -1 }, { name: "orders_buyer_created" }),
    db.collection("orders").createIndex({ sellerId: 1, createdAt: -1 }, { name: "orders_seller_created" }),
    db.collection("orders").createIndex({ listingId: 1 }, { name: "orders_listing_id" }),
    db.collection("orders").createIndex({ status: 1, paymentStatus: 1 }, { name: "orders_status_payment" }),

    // payments
    db.collection("payments").createIndex(
      { transactionId: 1 },
      { unique: true, name: "payments_transaction_id_unique" }
    ),
    db.collection("payments").createIndex({ orderId: 1 }, { name: "payments_order_id" }),

    // reviews
    db.collection("reviews").createIndex(
      { orderId: 1 },
      { unique: true, name: "reviews_order_id_unique" }
    ),
    db.collection("reviews").createIndex({ sellerId: 1, createdAt: -1 }, { name: "reviews_seller_created" }),

    // sellerApplications
    db.collection("sellerApplications").createIndex(
      { userId: 1, status: 1 },
      { name: "seller_applications_user_status" }
    ),
    db.collection("sellerApplications").createIndex({ status: 1, createdAt: -1 }, { name: "seller_applications_status_created" }),

    // notifications
    db.collection("notifications").createIndex(
      { userId: 1, isRead: 1, createdAt: -1 },
      { name: "notifications_user_read_created" }
    ),
  ]);

  console.log("[db] MongoDB indexes ensured.");
};

export const connectDB = async (): Promise<Db | null> => {
  if (database) {
    return database;
  }

  if (!env.MONGODB_URI) {
    console.warn(
      "[db] MONGODB_URI is not set. Skipping MongoDB connection until configured."
    );
    return null;
  }

  client = new MongoClient(env.MONGODB_URI);
  await client.connect();
  database = client.db();
  console.log(`[db] Connected to MongoDB database: ${database.databaseName}`);
  await ensureIndexes(database);
  return database;
};

export const getDB = (): Db => {
  if (!database) {
    throw new Error("Database not initialized. Call connectDB() first.");
  }
  return database;
};

export const isDBConnected = (): boolean => database !== null;

export const getMongoClient = (): MongoClient => {
  if (!client) {
    throw new Error("MongoClient not initialized. Call connectDB() first.");
  }
  return client;
};

export const closeDB = async (): Promise<void> => {
  if (client) {
    await client.close();
    client = null;
    database = null;
    console.log("[db] MongoDB connection closed.");
  }
};

// Typed collection accessors
export const getUsersCollection = (): Collection<IUser> =>
  getDB().collection<IUser>("users");

export const getCategoriesCollection = (): Collection<ICategory> =>
  getDB().collection<ICategory>("categories");

export const getListingsCollection = (): Collection<IListing> =>
  getDB().collection<IListing>("listings");

export const getOrdersCollection = (): Collection<IOrder> =>
  getDB().collection<IOrder>("orders");

export const getPaymentsCollection = (): Collection<IPayment> =>
  getDB().collection<IPayment>("payments");

export const getReviewsCollection = (): Collection<IReview> =>
  getDB().collection<IReview>("reviews");

export const getSellerApplicationsCollection = (): Collection<ISellerApplication> =>
  getDB().collection<ISellerApplication>("sellerApplications");

export const getNotificationsCollection = (): Collection<INotification> =>
  getDB().collection<INotification>("notifications");

export const collections = {
  get users() {
    return getUsersCollection();
  },
  get categories() {
    return getCategoriesCollection();
  },
  get listings() {
    return getListingsCollection();
  },
  get orders() {
    return getOrdersCollection();
  },
  get payments() {
    return getPaymentsCollection();
  },
  get reviews() {
    return getReviewsCollection();
  },
  get sellerApplications() {
    return getSellerApplicationsCollection();
  },
  get notifications() {
    return getNotificationsCollection();
  },
};
