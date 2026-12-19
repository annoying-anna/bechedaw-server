import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express, { Application, Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { env } from "./config/env";
import { getAuth } from "./lib/auth";
import { globalErrorHandler, notFoundHandler } from "./middlewares";
import { apiRoutes } from "./modules";
import { paymentsController } from "./modules/payments/payments.controller";
import { sendResponse } from "./utils";

const app: Application = express();

// Security headers
app.use(helmet());

// Exact CORS origin matching CLIENT_URL with credentials enabled
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

// Rate limiters
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    statusCode: 429,
    message: "Too many authentication requests. Please try again later.",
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
app.all("/api/auth/*splat", authLimiter, (req: Request, res: Response) => {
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
  sendResponse(res, {
    success: true,
    statusCode: 200,
    message: "Bechedaw.com API is running",
    data: {
      status: "ok",
      environment: env.NODE_ENV,
      uptime: process.uptime(),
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
