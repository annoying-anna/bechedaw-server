import Stripe from "stripe";
import { env } from "../config";
import { ApiError } from "../utils";

let stripeInstance: Stripe | null = null;

export const getStripe = (): Stripe => {
  const apiKey = env.STRIPE_SECRET_KEY || env.PAYMENT_GATEWAY_KEYS;

  if (!apiKey) {
    throw new ApiError(
      503,
      "Stripe payment service is not configured. Please set STRIPE_SECRET_KEY in your environment variables."
    );
  }

  if (!stripeInstance) {
    stripeInstance = new Stripe(apiKey);
  }

  return stripeInstance;
};
