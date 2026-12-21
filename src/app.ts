import { toNodeHandler } from "better-auth/node";
import compression from "compression";
import cors from "cors";
import express, { Application, Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import morgan from "morgan";
import { isDBConnected } from "./config/db";
import { env } from "./config/env";
import { getAuth } from "./lib/auth";
import { globalErrorHandler, notFoundHandler } from "./middlewares";
import { apiRoutes } from "./modules";
import { paymentsController } from "./modules/payments/payments.controller";
import { sendResponse } from "./utils";

const app: Application = express();

// Trust first proxy (Render / Vercel) so req.ip and rate limiters use real client IP
app.set("trust proxy", 1);

// Security headers & response compression
app.use(helmet());
app.use(compression());

if (env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// Exact CORS origin matching CLIENT_URL with credentials enabled
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

// Rate limiters (all use req.ip after trust proxy)
const authCredentialLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    statusCode: 429,
    message:
      "Too many sign-in or registration attempts. Please wait 15 minutes and try again.",
  },
});

const authSessionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    statusCode: 429,
    message: "Too many session requests. Please try again shortly.",
  },
});

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    statusCode: 429,
    message: "Too many assistant requests. Please wait a bit and try again.",
  },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: (req) => req.path === "/payments/webhook",
  message: {
    success: false,
    statusCode: 429,
    message: "Too many requests. Please try again shortly.",
  },
});

// BetterAuth handler MUST be mounted BEFORE express.json() (Express 5 wildcard syntax)
app.post("/api/auth/sign-in/*splat", authCredentialLimiter);
app.post("/api/auth/sign-up/*splat", authCredentialLimiter);
app.all("/api/auth/*splat", authSessionLimiter, (req: Request, res: Response) => {
  return toNodeHandler(getAuth())(req, res);
});

// Stripe webhook MUST receive raw body BEFORE express.json() for signature verification
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  paymentsController.webhookHandler
);

// Body parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limits for REST API
app.use("/api/ai", aiLimiter);
app.use("/api", apiLimiter);

// Health check route
app.get("/api/health", (_req: Request, res: Response) => {
  const dbStatus = isDBConnected() ? "connected" : "disconnected";

  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Bechedaw.com API is running",
    data: {
      status: "ok",
      uptime: process.uptime(),
      db: dbStatus,
      timestamp: new Date().toISOString(),
    },
  });
});

// Modular API routes
app.use("/api", apiRoutes);

// 404 & global error handling
app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
