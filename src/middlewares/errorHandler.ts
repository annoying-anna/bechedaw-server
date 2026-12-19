import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";

interface ErrorDetail {
  path: string;
  message: string;
}

export const globalErrorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statusCode = 500;
  let message = "Internal server error";
  let errorDetails: ErrorDetail[] | undefined;

  if (err instanceof ZodError) {
    statusCode = 400;
    message = "Validation error";
    errorDetails = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
  } else if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
  } else if (err instanceof SyntaxError && "status" in err && err.status === 400) {
    statusCode = 400;
    message = "Invalid JSON payload";
  } else if (err instanceof Error) {
    message = err.message || message;
  }

  const stack = err instanceof Error ? err.stack : undefined;

  res.status(statusCode).json({
    success: false,
    statusCode,
    message,
    ...(errorDetails ? { errors: errorDetails } : {}),
    ...(env.NODE_ENV === "development" && stack ? { stack } : {}),
  });
};
