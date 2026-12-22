import dotenv from "dotenv";

dotenv.config();

export const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || "development",
  MONGODB_URI: process.env.MONGODB_URI || "",
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET || "",
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || "http://localhost:5000",
  CLIENT_URL: process.env.CLIENT_URL || "http://localhost:3000",
  PAYMENT_GATEWAY_KEYS: process.env.PAYMENT_GATEWAY_KEYS || "",
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || "",
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || "",
  STRIPE_CURRENCY: (process.env.STRIPE_CURRENCY || "bdt").toLowerCase(),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  GEMINI_MODEL: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || "",
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || "",
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || "",
  SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL || "admin@bechedaw.com",
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || "Admin123",
  SEED_ADMIN_NAME: process.env.SEED_ADMIN_NAME || "Bechedaw Admin",
  SEED_SELLER_EMAIL: process.env.SEED_SELLER_EMAIL || "seller@bechedaw.com",
  SEED_SELLER_PASSWORD: process.env.SEED_SELLER_PASSWORD || "Seller123",
  SEED_BUYER_EMAIL: process.env.SEED_BUYER_EMAIL || "buyer@bechedaw.com",
  SEED_BUYER_PASSWORD: process.env.SEED_BUYER_PASSWORD || "Buyer123",
} as const;
