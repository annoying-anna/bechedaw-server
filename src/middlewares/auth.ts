import { fromNodeHeaders } from "better-auth/node";
import { NextFunction, Request, Response } from "express";
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from "jose";
import { ObjectId } from "mongodb";
import { env, getUsersCollection } from "../config";
import { getAuth } from "../lib/auth";
import type {
  IAuthUser,
  IUser,
  SellerStatus,
  UserRole,
} from "../modules/users/users.interface";
import { ApiError } from "../utils/ApiError";

const isUserRole = (value: unknown): value is UserRole =>
  value === "admin" || value === "user" || value === "seller";

const isSellerStatus = (value: unknown): value is SellerStatus =>
  value === "pending" || value === "approved" || value === "rejected";

const findFreshUser = async (
  userId?: string,
  email?: string
): Promise<IUser | null> => {
  const users = getUsersCollection();

  if (userId) {
    if (ObjectId.isValid(userId)) {
      const byObjectId = await users.findOne({ _id: new ObjectId(userId) });
      if (byObjectId) return byObjectId;
    }

    const byStringId = await users.findOne({ _id: userId });
    if (byStringId) return byStringId;
  }

  if (email) {
    return users.findOne({ email: email.toLowerCase() });
  }

  return null;
};

const toAuthUser = (doc: IUser, fallbackId: string): IAuthUser => ({
  id: doc._id ? String(doc._id) : fallbackId,
  email: doc.email,
  name: doc.name,
  role: isUserRole(doc.role) ? doc.role : "user",
  sellerStatus: isSellerStatus(doc.sellerStatus) ? doc.sellerStatus : null,
  isBanned: Boolean(doc.isBanned),
});

export const verifyAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const hasCookie = Boolean(req.headers.cookie);

    if (!authHeader && !hasCookie) {
      return next(new ApiError(401, "Authentication required"));
    }

    const auth = getAuth();

    let resolvedUserId: string | undefined;
    let resolvedEmail: string | undefined;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (!token) {
        return next(new ApiError(401, "Authentication token is missing"));
      }

      try {
        const jwks = (await auth.api.getJwks()) as JSONWebKeySet;
        if (!jwks.keys || jwks.keys.length === 0) {
          return next(new ApiError(401, "Invalid or unverifiable token"));
        }

        const keySet = createLocalJWKSet(jwks);
        const { payload } = await jwtVerify(token, keySet, {
          issuer: env.BETTER_AUTH_URL,
          audience: env.BETTER_AUTH_URL,
        });

        resolvedUserId = typeof payload.sub === "string" ? payload.sub : undefined;
        resolvedEmail =
          typeof payload.email === "string" ? payload.email : undefined;
      } catch {
        return next(new ApiError(401, "Invalid or expired authentication token"));
      }
    } else {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });

      if (!session?.user) {
        return next(new ApiError(401, "Authentication required"));
      }

      resolvedUserId = session.user.id;
      resolvedEmail = session.user.email;
    }

    const dbUser = await findFreshUser(resolvedUserId, resolvedEmail);
    if (!dbUser) {
      return next(new ApiError(401, "Authenticated user no longer exists"));
    }

    if (dbUser.isBanned) {
      return next(
        new ApiError(
          403,
          "Your account has been banned. Please contact support."
        )
      );
    }

    req.user = toAuthUser(dbUser, resolvedUserId || "");
    next();
  } catch (error) {
    next(error);
  }
};

export const optionalAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const hasCookie = Boolean(req.headers.cookie);

    if (!authHeader && !hasCookie) {
      return next();
    }

    const auth = getAuth();

    let resolvedUserId: string | undefined;
    let resolvedEmail: string | undefined;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (!token) return next();

      const jwks = (await auth.api.getJwks()) as JSONWebKeySet;
      if (!jwks.keys || jwks.keys.length === 0) return next();

      const keySet = createLocalJWKSet(jwks);
      const { payload } = await jwtVerify(token, keySet, {
        issuer: env.BETTER_AUTH_URL,
        audience: env.BETTER_AUTH_URL,
      });

      resolvedUserId = typeof payload.sub === "string" ? payload.sub : undefined;
      resolvedEmail =
        typeof payload.email === "string" ? payload.email : undefined;
    } else if (req.headers.cookie) {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });

      if (!session?.user) return next();

      resolvedUserId = session.user.id;
      resolvedEmail = session.user.email;
    } else {
      return next();
    }

    const dbUser = await findFreshUser(resolvedUserId, resolvedEmail);
    if (dbUser && !dbUser.isBanned) {
      req.user = toAuthUser(dbUser, resolvedUserId || "");
    }
    next();
  } catch {
    next();
  }
};

export const requireRole = (...roles: UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new ApiError(401, "Authentication required"));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          "Forbidden: you do not have permission to access this resource"
        )
      );
    }

    next();
  };
};

export const requireApprovedSeller = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    return next(new ApiError(401, "Authentication required"));
  }

  if (req.user.role !== "seller" || req.user.sellerStatus !== "approved") {
    return next(
      new ApiError(
        403,
        "Forbidden: only approved sellers can access this resource"
      )
    );
  }

  next();
};

export const requireApprovedSellerOrAdmin = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    return next(new ApiError(401, "Authentication required"));
  }

  if (
    req.user.role === "admin" ||
    (req.user.role === "seller" && req.user.sellerStatus === "approved")
  ) {
    return next();
  }

  return next(
    new ApiError(
      403,
      "Forbidden: only approved sellers or admins can perform this action"
    )
  );
};
