import express from "express";
import compression from "compression";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import healthRoutes from "./routes/health.routes.js";
import meRoutes from "./routes/me.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import vendorMenuRoutes from "./routes/vendorMenu.routes.js";
import adminMenuRoutes from "./routes/adminMenu.routes.js";
import publicMenuRoutes from "./routes/publicMenu.routes.js";
import customerOrderRoutes from "./routes/customerOrder.routes.js";
import vendorOrderRoutes from "./routes/vendorOrder.routes.js";
import vendorStatsRoutes from "./routes/vendorStats.routes.js";
import userRoutes from "./routes/user.routes.js";

const app = express();

if (env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.use(helmet());
app.use(compression());

// NOTE: the Stripe webhook route (Phase 12) is registered HERE, before express.json(),
// because Stripe's signature is checked against the raw request body.

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many requests, please try again later." },
  })
);

app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({
    success: true,
    name: "PizzaHub API",
    message: "The PizzaHub API server is running. Open the website to order pizza.",
    health: "/api/health",
  });
});

app.use("/api/health", healthRoutes);
app.use("/api/me", meRoutes); // temporary, removed later
app.use("/api/upload", uploadRoutes);
app.use("/api/vendor/menu", vendorMenuRoutes);
app.use("/api/admin/menu", adminMenuRoutes);
app.use("/api/menu", publicMenuRoutes);
app.use("/api/customer/orders", customerOrderRoutes);
app.use("/api/vendor/orders", vendorOrderRoutes);
app.use("/api/vendor/stats", vendorStatsRoutes);
app.use("/api/users", userRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;