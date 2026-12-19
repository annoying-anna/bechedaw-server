import { Router } from "express";
import { usersRoutes } from "./users/users.route";
import { categoriesRoutes } from "./categories/categories.route";
import { listingsRoutes } from "./listings/listings.route";
import { ordersRoutes } from "./orders/orders.route";
import { paymentsRoutes } from "./payments/payments.route";
import { reviewsRoutes } from "./reviews/reviews.route";
import { sellerApplicationsRoutes } from "./sellerApplications/sellerApplications.route";
import { analyticsRoutes } from "./analytics/analytics.route";
import { aiRoutes } from "./ai/ai.route";
import { notificationsRoutes } from "./notifications/notifications.route";
import { uploadsRoutes } from "./uploads/uploads.route";

const router = Router();

// BetterAuth handles all /api/auth/*splat routes in src/app.ts before express.json()
const moduleRoutes: Array<{ path: string; route: Router }> = [
  { path: "/users", route: usersRoutes },
  { path: "/categories", route: categoriesRoutes },
  { path: "/listings", route: listingsRoutes },
  { path: "/orders", route: ordersRoutes },
  { path: "/payments", route: paymentsRoutes },
  { path: "/reviews", route: reviewsRoutes },
  { path: "/seller-applications", route: sellerApplicationsRoutes },
  { path: "/analytics", route: analyticsRoutes },
  { path: "/ai", route: aiRoutes },
  { path: "/notifications", route: notificationsRoutes },
  { path: "/uploads", route: uploadsRoutes },
];

moduleRoutes.forEach(({ path, route }) => {
  router.use(path, route);
});

export const apiRoutes = router;
