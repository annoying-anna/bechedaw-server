import { Response } from "express";

export interface ApiResponse<T> {
  success: boolean;
  statusCode: number;
  message: string;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
  data?: T;
}

export const sendResponse = <T>(res: Response, payload: ApiResponse<T>): void => {
  res.status(payload.statusCode).json({
    success: payload.success,
    statusCode: payload.statusCode,
    message: payload.message,
    ...(payload.meta !== undefined ? { meta: payload.meta } : {}),
    ...(payload.data !== undefined ? { data: payload.data } : {}),
  });
};
