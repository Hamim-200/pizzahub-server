import type { Filter } from "mongodb";
import { getDB } from "../config/db.js";
import { ACTIVE_ORDER_STATUSES } from "../constants/order.js";
import type { MenuItemDoc } from "../types/menu.js";
import type { OrderDoc } from "../types/order.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { parseObjectId } from "../utils/ids.js";
import { enrichOrders } from "../utils/orderViews.js";
import { getUser } from "../utils/requestUser.js";
import { createOrderSchema, orderQuerySchema } from "../validators/order.schemas.js";

const orders = () => getDB().collection<OrderDoc>("orders");
const menuItems = () => getDB().collection<MenuItemDoc>("menuItems");

export const createOrder = asyncHandler(async (req, res) => {
  const user = getUser(req);
  const data = createOrderSchema.parse(req.body);

  const itemOid = parseObjectId(data.itemId);
  if (!itemOid) throw ApiError.notFound("Menu item not found");

  const item = await menuItems().findOne({ _id: itemOid });
  if (!item || item.status !== "approved") {
    throw ApiError.notFound("This item is not available for ordering");
  }

  if (item.vendorId === user.id) {
    throw ApiError.forbidden("You cannot order your own menu item");
  }

  // Delivery date must be today or later (compared in UTC).
  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  if (data.deliveryDate < todayUtc) {
    throw ApiError.badRequest("Delivery date cannot be in the past");
  }

  const duplicate = await orders().findOne({
    itemId: data.itemId,
    customerId: user.id,
    deliveryDate: data.deliveryDate,
    status: { $in: ACTIVE_ORDER_STATUSES },
  });
  if (duplicate) {
    throw ApiError.conflict("You already have an active order for this item on that date");
  }

  const doc: OrderDoc = {
    itemId: data.itemId,
    vendorId: item.vendorId, // from the item, never from the client
    customerId: user.id, // from the verified token, never from the client
    deliveryDate: data.deliveryDate,
    deliveryAddress: data.deliveryAddress,
    message: data.message,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  const result = await orders().insertOne(doc);

  res.status(201).json({
    success: true,
    message: "Order placed. The restaurant will review it soon.",
    order: { ...doc, _id: result.insertedId },
  });
});

export const listMyOrders = asyncHandler(async (req, res) => {
  const user = getUser(req);
  const query = orderQuerySchema.parse(req.query);

  const filter: Filter<OrderDoc> = { customerId: user.id };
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
    orders: await enrichOrders(list, { includeCustomer: false }),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  });
});

export const getMyOrder = asyncHandler(async (req, res) => {
  const user = getUser(req);
  const oid = parseObjectId(String(req.params.id));
  if (!oid) throw ApiError.notFound("Order not found");

  const order = await orders().findOne({ _id: oid });
  if (!order) throw ApiError.notFound("Order not found");
  if (order.customerId !== user.id) {
    throw ApiError.forbidden("You can only view your own orders");
  }

  const [view] = await enrichOrders([order], { includeCustomer: false });
  res.json({ success: true, order: view });
});

export const cancelMyOrder = asyncHandler(async (req, res) => {
  const user = getUser(req);
  const oid = parseObjectId(String(req.params.id));
  if (!oid) throw ApiError.notFound("Order not found");

  // One atomic step: it must be MY order AND still pending.
  const updated = await orders().findOneAndUpdate(
    { _id: oid, customerId: user.id, status: "pending" },
    { $set: { status: "cancelled", updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!updated) {
    const existing = await orders().findOne({ _id: oid });
    if (!existing) throw ApiError.notFound("Order not found");
    if (existing.customerId !== user.id) {
      throw ApiError.forbidden("You can only cancel your own orders");
    }
    throw ApiError.conflict(`This order is already ${existing.status} and cannot be cancelled`);
  }

  res.json({ success: true, message: "Order cancelled", order: updated });
});

export const customerStats = asyncHandler(async (req, res) => {
  const user = getUser(req);

  const rows = await orders()
    .aggregate<{ _id: string; count: number }>([
      { $match: { customerId: user.id } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ])
    .toArray();

  const by = new Map(rows.map((r) => [r._id, r.count]));
  const total = rows.reduce((sum, r) => sum + r.count, 0);

  res.json({
    success: true,
    stats: {
      total,
      pending: by.get("pending") ?? 0,
      accepted: by.get("accepted") ?? 0,
      rejected: by.get("rejected") ?? 0,
      cancelled: by.get("cancelled") ?? 0,
    },
  });
});