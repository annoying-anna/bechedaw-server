import { ObjectId } from "mongodb";
import { beforeEach, expect, it, vi } from "vitest";
import * as db from "../src/config/db";
import { env } from "../src/config/env";
import * as stripe from "../src/lib/stripe";
import { paymentsService } from "../src/modules/payments/payments.service";
import { notificationsService } from "../src/modules/notifications/notifications.service";

const actor = { id: "buyer", role: "user", email: "buyer@example.com", isBanned: false } as const;
const order = {
  _id: new ObjectId(), buyerId: actor.id, sellerId: "seller", listingId: new ObjectId().toString(),
  amount: 100, status: "pending", paymentStatus: "unpaid",
};
const metadata = { orderId: String(order._id), buyerId: actor.id, sellerId: order.sellerId, listingId: order.listingId };
const session = {
  id: "cs_test", payment_intent: "pi_test", payment_status: "paid",
  amount_total: 10000, currency: env.STRIPE_CURRENCY, metadata,
};
const refund = vi.fn();
const claim = vi.fn();
const findPayment = vi.fn();
const insert = vi.fn();
const update = vi.fn();
const verify = () => paymentsService.verifyCheckoutSession(session.id, actor);

beforeEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  refund.mockResolvedValue({ id: "re_test" });
  claim.mockResolvedValue({ status: "approved" });
  findPayment.mockResolvedValue(null);
  insert.mockImplementation(async (_, update) => ({ ...update.$set, _id: new ObjectId() }));
  update.mockResolvedValue({ ...order, status: "confirmed", paymentStatus: "paid" });
  vi.spyOn(stripe, "getStripe").mockReturnValue({
    checkout: { sessions: { retrieve: vi.fn().mockResolvedValue(session) } },
    refunds: { create: refund },
  } as never);
  vi.spyOn(db, "getMongoClient").mockReturnValue({
    withSession: (run: Function) => run({ withTransaction: (work: Function) => work() }),
  } as never);
  vi.spyOn(db, "getOrdersCollection").mockReturnValue({
    findOne: vi.fn().mockResolvedValue(order), findOneAndUpdate: update,
  } as never);
  vi.spyOn(db, "getListingsCollection").mockReturnValue({ findOneAndUpdate: claim } as never);
  vi.spyOn(db, "getPaymentsCollection").mockReturnValue({ findOne: findPayment, findOneAndUpdate: insert, updateOne: insert } as never);
  vi.spyOn(notificationsService, "createNotification").mockResolvedValue(undefined as never);
});

it("records a verified charge once and recognizes a replay without refunding", async () => {
  expect((await verify()).order.status).toBe("confirmed");
  findPayment.mockResolvedValue(insert.mock.calls[0][1].$set);
  expect((await verify()).alreadyProcessed).toBe(true);
  expect(insert).toHaveBeenCalledTimes(1);
  expect(claim).toHaveBeenCalledTimes(1);
  expect(refund).not.toHaveBeenCalled();
});

it("refunds a stale checkout amount without selling the listing", async () => {
  vi.mocked(stripe.getStripe().checkout.sessions.retrieve).mockResolvedValueOnce({ ...session, amount_total: 9000 } as never);
  expect((await verify()).refunded).toBe(true);
  expect(claim).not.toHaveBeenCalled();
  expect(refund).toHaveBeenCalledWith({ payment_intent: "pi_test" }, { idempotencyKey: "unavailable-pi_test" });
  expect(update.mock.calls[0][0]).toMatchObject({ amount: 90, paymentStatus: "unpaid" });
});

it("rejects mismatched payment metadata before changing any record", async () => {
  vi.mocked(stripe.getStripe().checkout.sessions.retrieve).mockResolvedValueOnce({ ...session, metadata: { ...metadata, buyerId: "other" } } as never);
  await expect(verify()).rejects.toThrow(/metadata/);
  expect(claim).not.toHaveBeenCalled();
  expect(insert).not.toHaveBeenCalled();
});

it("does not refund a transaction twice after a competing purchase", async () => {
  claim.mockResolvedValue(null);
  await verify();
  findPayment.mockResolvedValue(insert.mock.calls[0][1].$set);
  expect((await verify()).refunded).toBe(true);
  expect(refund).toHaveBeenCalledTimes(1);
});
