import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { jwt } from "better-auth/plugins/jwt";
import { env, getDB, getMongoClient } from "../config";
import { passwordSchema } from "../modules/auth/auth.validation";

const DEV_FALLBACK_SECRET = "bechedaw-dev-secret-change-in-production-min-32-chars";

const createAuthInstance = () => {
  if (!env.BETTER_AUTH_SECRET && env.NODE_ENV === "production") {
    throw new Error(
      "BETTER_AUTH_SECRET must be set in production environment."
    );
  }

  return betterAuth({
    database: mongodbAdapter(getDB(), {
      client: getMongoClient(),
      transaction: false,
    }),
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET || DEV_FALLBACK_SECRET,
    trustedOrigins: [env.CLIENT_URL],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
    },
    user: {
      modelName: "users",
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "user",
          input: true,
        },
        profileImage: {
          type: "string",
          required: false,
          input: true,
        },
        phone: {
          type: "string",
          required: false,
          input: true,
        },
        address: {
          type: "string",
          required: false,
          input: true,
        },
        sellerStatus: {
          type: "string",
          required: false,
          defaultValue: null,
          input: false,
        },
        businessName: {
          type: "string",
          required: false,
          input: true,
        },
        businessDescription: {
          type: "string",
          required: false,
          input: true,
        },
        isBanned: {
          type: "boolean",
          required: false,
          defaultValue: false,
          input: false,
        },
        wishlist: {
          type: "string[]",
          required: false,
          defaultValue: [],
          input: false,
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email") {
          return;
        }

        const body = (ctx.body ?? {}) as Record<string, unknown>;
        const password = typeof body.password === "string" ? body.password : "";
        const parsedPassword = passwordSchema.safeParse(password);

        if (!parsedPassword.success) {
          throw new APIError("BAD_REQUEST", {
            message:
              parsedPassword.error.issues[0]?.message ||
              "Password does not meet security requirements",
          });
        }

        if (body.role === "admin") {
          throw new APIError("FORBIDDEN", {
            message: "Self-registration as admin is not allowed",
          });
        }

        if (
          body.role !== undefined &&
          body.role !== "user" &&
          body.role !== "seller"
        ) {
          throw new APIError("BAD_REQUEST", {
            message: "Invalid role. Must be 'user' or 'seller'.",
          });
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const rawRole = (user as Record<string, unknown>).role;
            const role = rawRole === "seller" ? "seller" : "user";
            const sellerStatus = role === "seller" ? "pending" : null;
            const profileImage =
              typeof (user as Record<string, unknown>).profileImage === "string"
                ? ((user as Record<string, unknown>).profileImage as string)
                : user.image ?? undefined;

            return {
              data: {
                ...user,
                role,
                sellerStatus,
                profileImage,
                isBanned: false,
                wishlist: [],
              },
            };
          },
        },
      },
    },
    plugins: [
      jwt({
        jwt: {
          expirationTime: "7d",
          definePayload: ({ user }) => ({
            sub: user.id,
            email: user.email,
            name: user.name,
            role: user.role ?? "user",
            sellerStatus: user.sellerStatus ?? null,
            isBanned: Boolean(user.isBanned),
          }),
        },
      }),
    ],
  });
};

export type AppAuth = ReturnType<typeof createAuthInstance>;

let authInstance: AppAuth | null = null;

export const getAuth = (): AppAuth => {
  if (!authInstance) {
    authInstance = createAuthInstance();
  }
  return authInstance;
};

export const resetAuth = (): void => {
  authInstance = null;
};
