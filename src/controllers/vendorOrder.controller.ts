import type { Request } from "express";
import type { Filter } from "mongodb";
import { getDB } from "../config/db.js";
import { ACTIVE_STATUSES } from "../constants/menu.js";
import type { MenuItemDoc } from "../types/menu.js";
import type { OrderDoc } from "../types/order.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { parseObjectId } from "../utils/ids.js";
import { enrichOrders } from "../utils/orderViews.js";
import { isPremiumActive } from "../utils/premium.js";
import { getUser } from "../utils/requestUser.js";
import { orderQuerySchema } from "../validators/order.schemas.js";

const orders = () => getDB().collection<OrderDoc>("orders");
const menuItems = () => getDB().collection<MenuItemDoc>("menuItems");

export const listVendorOrders = asyncHandler(async (req, res) => {
  const user = getUser(req);
  const query = orderQuerySchema.parse(req.query);

  const filter: Filter<OrderDoc> = { vendorId: user.id };
  if (query.status) filter.status = query.status;

  const [list, total] = await Promise.all([
    orders()
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
    orders().countDocuments(filter),
  ]);

  res.json({
    success: true,
    orders: await enrichOrders(list, { includeCustomer: true }),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  });
});

// Shared by accept and reject.
async function decide(req: Request, status: "accepted" | "rejected") {
  const user = getUser(req);
  const oid = parseObjectId(String(req.params.id));
  if (!oid) throw ApiError.notFound("Order not found");

  // One atomic step: it must be an order for MY item AND still pending.
  const updated = await orders().findOneAndUpdate(
    { _id: oid, vendorId: user.id, status: "pending" },
    { $set: { status, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!updated) {
    const existing = await orders().findOne({ _id: oid });
    if (!existing) throw ApiError.notFound("Order not found");
    if (existing.vendorId !== user.id) {
      throw ApiError.forbidden("You can only manage orders for your own menu items");
    }
    throw ApiError.conflict(`This order was already ${existing.status}`);
  }

  return updated;
}

export const acceptOrder = asyncHandler(async (req, res) => {
  const order = await decide(req, "accepted");
  res.json({ success: true, message: "Order accepted", order });
});

export const rejectOrder = asyncHandler(async (req, res) => {
  const order = await decide(req, "rejected");
  res.json({ success: true, message: "Order rejected", order });
});

export const vendorStats = asyncHandler(async (req, res) => {
  const user = getUser(req);

  const [totalItems, activeItems, statusRows] = await Promise.all([
    menuItems().countDocuments({ vendorId: user.id }),
    menuItems().countDocuments({ vendorId: user.id, status: { $in: ACTIVE_STATUSES } }),
    orders()
      .aggregate<{ _id: string; count: number }>([
        { $match: { vendorId: user.id } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ])
      .toArray(),
  ]);

  const by = new Map(statusRows.map((r) => [r._id, r.count]));
  const premium = isPremiumActive(user);

  res.json({
    success: true,
    stats: {
      totalItems,
      activeItems,
      pendingOrders: by.get("pending") ?? 0,
      acceptedOrders: by.get("accepted") ?? 0,
      ordersByStatus: {
        pending: by.get("pending") ?? 0,
        accepted: by.get("accepted") ?? 0,
        rejected: by.get("rejected") ?? 0,
        cancelled: by.get("cancelled") ?? 0,
      },
      subscriptionPlan: premium ? "premium" : "free",
      subscriptionExpiresAt: premium ? user.subscriptionExpiresAt : null,
    },
  });
});