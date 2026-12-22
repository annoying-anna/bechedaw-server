import {
  closeDB,
  connectDB,
  env,
  getDB,
  getListingsCollection,
  getNotificationsCollection,
  getOrdersCollection,
  getPaymentsCollection,
  getReviewsCollection,
  getSellerApplicationsCollection,
  getUsersCollection,
} from "../src/config";

const PROTECTED_SEED_EMAILS = new Set(
  [
    "admin@bechedaw.com",
    "seller@bechedaw.com",
    "seller2@bechedaw.com",
    "seller3@bechedaw.com",
    "buyer@bechedaw.com",
    env.SEED_ADMIN_EMAIL,
    env.SEED_SELLER_EMAIL,
    env.SEED_BUYER_EMAIL,
  ]
    .filter(Boolean)
    .map((e) => e.toLowerCase())
);

const executeDelete = process.argv.includes("--yes");

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function main() {
  if (!env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be configured in .env to run cleanup.");
  }

  await connectDB();

  const db = getDB();
  const usersCol = getUsersCollection();
  const listingsCol = getListingsCollection();
  const ordersCol = getOrdersCollection();
  const paymentsCol = getPaymentsCollection();
  const reviewsCol = getReviewsCollection();
  const notificationsCol = getNotificationsCollection();
  const sellerAppsCol = getSellerApplicationsCollection();
  const accountCol = db.collection("account");
  const sessionCol = db.collection("session");

  // 1. Find audit listings (title starts with "Audit ")
  const auditListings = await listingsCol
    .find({ title: { $regex: /^Audit / } }, { projection: { _id: 1, title: 1 } })
    .toArray();
  const auditListingIds = auditListings.map((l) => String(l._id));
  const auditListingObjIds = auditListings.map((l) => l._id);

  // 2. Find audit users (emails matching audit patterns)
  const auditUsers = await usersCol
    .find(
      { email: { $regex: /^audit[._-]/i } },
      { projection: { _id: 1, email: 1 } }
    )
    .toArray();

  // Safety checks: abort if > 10 users matched or any match is a protected seeded email
  if (auditUsers.length > 10) {
    throw new Error(
      `Safety abort: matched ${auditUsers.length} audit users (> 10 limit).`
    );
  }
  for (const u of auditUsers) {
    if (PROTECTED_SEED_EMAILS.has((u.email || "").toLowerCase())) {
      throw new Error(
        `Safety abort: matched protected seeded account "${u.email}".`
      );
    }
  }

  const auditUserIds = auditUsers.map((u) => String(u._id));
  const auditUserObjIds = auditUsers.map((u) => u._id);
  const auditUserIdVariants = [...auditUserIds, ...auditUserObjIds];

  // 3. Find related orders, payments, reviews, sellerApplications, notifications, BetterAuth account/session, wishlist entries
  const orderFilter =
    auditUserIds.length > 0 || auditListingIds.length > 0
      ? {
          $or: [
            ...(auditUserIds.length > 0
              ? [
                  { buyerId: { $in: auditUserIds } },
                  { sellerId: { $in: auditUserIds } },
                ]
              : []),
            ...(auditListingIds.length > 0
              ? [{ listingId: { $in: auditListingIds } }]
              : []),
          ],
        }
      : { _id: { $in: [] } };

  const auditOrders = await ordersCol
    .find(orderFilter, { projection: { _id: 1 } })
    .toArray();
  const auditOrderIds = auditOrders.map((o) => String(o._id));

  const paymentFilter =
    auditOrderIds.length > 0 || auditUserIds.length > 0
      ? {
          $or: [
            ...(auditOrderIds.length > 0
              ? [{ orderId: { $in: auditOrderIds } }]
              : []),
            ...(auditUserIds.length > 0
              ? [{ buyerId: { $in: auditUserIds } }]
              : []),
          ],
        }
      : { _id: { $in: [] } };

  const reviewFilter =
    auditOrderIds.length > 0 ||
    auditUserIds.length > 0 ||
    auditListingIds.length > 0
      ? {
          $or: [
            ...(auditOrderIds.length > 0
              ? [{ orderId: { $in: auditOrderIds } }]
              : []),
            ...(auditUserIds.length > 0
              ? [{ reviewerId: { $in: auditUserIds } }]
              : []),
            ...(auditListingIds.length > 0
              ? [{ listingId: { $in: auditListingIds } }]
              : []),
          ],
        }
      : { _id: { $in: [] } };

  const notificationOr: Record<string, unknown>[] = [];
  if (auditUserIds.length > 0) {
    notificationOr.push({ userId: { $in: auditUserIds } });
  }
  for (const id of [...auditListingIds, ...auditOrderIds]) {
    const rx = new RegExp(escapeRegex(id), "i");
    notificationOr.push({ link: rx }, { message: rx });
  }
  for (const l of auditListings) {
    if (l.title) {
      notificationOr.push({ message: new RegExp(escapeRegex(l.title), "i") });
    }
  }
  if (auditListingIds.length > 0) {
    notificationOr.push({ listingId: { $in: auditListingIds } });
  }
  if (auditOrderIds.length > 0) {
    notificationOr.push({ orderId: { $in: auditOrderIds } });
  }
  const notificationFilter =
    notificationOr.length > 0 ? { $or: notificationOr } : { _id: { $in: [] } };

  const sellerAppFilter =
    auditUserIds.length > 0
      ? { userId: { $in: auditUserIds } }
      : { _id: { $in: [] } };

  const authRecordFilter =
    auditUserIdVariants.length > 0
      ? { userId: { $in: auditUserIdVariants } }
      : { _id: { $in: [] } };

  const wishlistUsersCount =
    auditListingIds.length > 0
      ? await usersCol.countDocuments({ wishlist: { $in: auditListingIds } })
      : 0;

  const [
    paymentsCount,
    reviewsCount,
    notificationsCount,
    sellerAppsCount,
    accountsCount,
    sessionsCount,
  ] = await Promise.all([
    paymentsCol.countDocuments(paymentFilter),
    reviewsCol.countDocuments(reviewFilter),
    notificationsCol.countDocuments(notificationFilter),
    sellerAppsCol.countDocuments(sellerAppFilter),
    accountCol.countDocuments(authRecordFilter),
    sessionCol.countDocuments(authRecordFilter),
  ]);

  console.log(
    executeDelete
      ? "[cleanup] EXECUTING (--yes passed):"
      : "[cleanup] DRY RUN (pass --yes to execute):"
  );
  console.log(
    `  Audit listings (^"Audit "): ${auditListings.length}`,
    auditListings.map((l) => l.title)
  );
  console.log(
    `  Audit users (^audit[._-]):  ${auditUsers.length}`,
    auditUsers.map((u) => u.email)
  );
  console.log(`  BetterAuth accounts:        ${accountsCount}`);
  console.log(`  BetterAuth sessions:        ${sessionsCount}`);
  console.log(`  Orders:                     ${auditOrders.length}`);
  console.log(`  Payments:                   ${paymentsCount}`);
  console.log(`  Reviews:                    ${reviewsCount}`);
  console.log(`  Notifications:              ${notificationsCount}`);
  console.log(`  Seller applications:        ${sellerAppsCount}`);
  console.log(`  Users with wishlist pulls:  ${wishlistUsersCount}`);

  if (!executeDelete) {
    console.log("\n[cleanup] Dry run complete. No documents were modified.");
    return;
  }

  if (auditListingObjIds.length > 0) {
    await listingsCol.deleteMany({ _id: { $in: auditListingObjIds } });
  }
  if (accountsCount > 0) {
    await accountCol.deleteMany(authRecordFilter);
  }
  if (sessionsCount > 0) {
    await sessionCol.deleteMany(authRecordFilter);
  }
  if (auditUserObjIds.length > 0) {
    await usersCol.deleteMany({ _id: { $in: auditUserObjIds } });
  }
  if (auditOrders.length > 0) {
    await ordersCol.deleteMany(orderFilter);
  }
  if (paymentsCount > 0) {
    await paymentsCol.deleteMany(paymentFilter);
  }
  if (reviewsCount > 0) {
    await reviewsCol.deleteMany(reviewFilter);
  }
  if (notificationsCount > 0) {
    await notificationsCol.deleteMany(notificationFilter);
  }
  if (sellerAppsCount > 0) {
    await sellerAppsCol.deleteMany(sellerAppFilter);
  }
  if (wishlistUsersCount > 0) {
    await usersCol.updateMany(
      { wishlist: { $in: auditListingIds } },
      { $pull: { wishlist: { $in: auditListingIds } } }
    );
  }

  const [
    postUsers,
    postListingsTotal,
    postListingsActiveApproved,
    postOrders,
    postPayments,
    postReviews,
  ] = await Promise.all([
    usersCol.countDocuments({}),
    listingsCol.countDocuments({}),
    listingsCol.countDocuments({
      status: { $in: ["approved", "active"] },
      isDeleted: { $ne: true },
    }),
    ordersCol.countDocuments({}),
    paymentsCol.countDocuments({}),
    reviewsCol.countDocuments({}),
  ]);

  console.log("\n[cleanup] Post-cleanup counts:");
  console.log(`  users:                     ${postUsers} (expect 5)`);
  console.log(
    `  listings:                  ${postListingsTotal} total, ${postListingsActiveApproved} active approved (expect 35 total, 24 active approved)`
  );
  console.log(`  orders:                    ${postOrders} (expect 6)`);
  console.log(`  payments:                  ${postPayments} (expect 6)`);
  console.log(`  reviews:                   ${postReviews} (expect 5)`);
}

main()
  .catch((err) => {
    console.error("[cleanup] Failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDB();
  });
