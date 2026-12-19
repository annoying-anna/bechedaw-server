import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express, { Application, Request, Response } from "express";
import { env } from "./config/env";
import { getAuth } from "./lib/auth";
import { globalErrorHandler, notFoundHandler } from "./middlewares";
import { apiRoutes } from "./modules";
import { paymentsController } from "./modules/payments/payments.controller";
import { sendResponse } from "./utils";

const app: Application = express();

// Core CORS middleware
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

// BetterAuth handler MUST be mounted BEFORE express.json() (Express 5 wildcard syntax)
app.all("/api/auth/*splat", (req: Request, res: Response) => {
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
