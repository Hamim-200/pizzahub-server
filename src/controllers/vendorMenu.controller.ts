import type { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";
import { ACTIVE_STATUSES, FREE_PLAN_ACTIVE_LIMIT } from "../constants/menu.js";
import { ACTIVE_ORDER_STATUSES } from "../constants/order.js";
import type { AuthUser } from "../types/auth.js";
import type { MenuItemDoc } from "../types/menu.js";
import type { OrderDoc } from "../types/order.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { parseObjectId } from "../utils/ids.js";
import { isPremiumActive } from "../utils/premium.js";
import { getUser } from "../utils/requestUser.js";
import {
  availabilitySchema,
  createMenuItemSchema,
  updateMenuItemSchema,
} from "../validators/menu.schemas.js";

const items = () => getDB().collection<MenuItemDoc>("menuItems");
const orders = () => getDB().collection<OrderDoc>("orders");

// Free vendors may have at most 3 active (pending or approved) items.
async function assertWithinPlanLimit(user: AuthUser, excludeId?: ObjectId) {
  if (isPremiumActive(user)) return;

  const count = await items().countDocuments({
    vendorId: user.id,
    status: { $in: ACTIVE_STATUSES },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  });

  if (count >= FREE_PLAN_ACTIVE_LIMIT) {
    throw ApiError.forbidden(
      `Free plan allows up to ${FREE_PLAN_ACTIVE_LIMIT} active menu items. Upgrade to Premium to publish more.`
    );
  }
}

// Finds an item and makes sure it belongs to this vendor (404 or 403 otherwise).
async function findOwnedItem(idParam: string, user: AuthUser) {
  const oid = parseObjectId(idParam);
  if (!oid) throw ApiError.notFound("Menu item not found");

  const item = await items().findOne({ _id: oid });
  if (!item) throw ApiError.notFound("Menu item not found");
  if (item.vendorId !== user.id) {
    throw ApiError.forbidden("You can only manage your own menu items");
  }
  return item;
}

export const createMenuItem = asyncHandler(async (req, res) => {
  const user = getUser(req);
  const data = createMenuItemSchema.parse(req.body);

  await assertWithinPlanLimit(user);

  const now = new Date();
  const doc: MenuItemDoc = {
    vendorId: user.id,
    ...data,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  const result = await items().insertOne(doc);

  res.status(201).json({
    success: true,
    message: "Menu item submitted and is waiting for admin approval",
    item: { ...doc, _id: result.insertedId },
  });
});

export const listMyItems = asyncHandler(async (req, res) => {
  const user = getUser(req);
  const list = await items().find({ vendorId: user.id }).sort({ createdAt: -1 }).toArray();
  res.json({ success: true, count: list.length, items: list });
});

export const getMyItem = asyncHandler(async (req, res) => {
  const item = await findOwnedItem(String(req.params.id), getUser(req));
  res.json({ success: true, item });
});

export const updateMyItem = asyncHandler(async (req, res) => {
  const user = getUser(req);
  const item = await findOwnedItem(String(req.params.id), user);
  const changes = updateMenuItemSchema.parse(req.body);

  // Any edit goes back to the admin for review. An inactive item stays inactive.
  const nextStatus = item.status === "inactive" ? "inactive" : "pending";
  const extra =
    item.status === "inactive" ? { statusBeforeInactive: "pending" as const } : {};

  const updated = await items().findOneAndUpdate(
    { _id: item._id },
    { $set: { ...changes, status: nextStatus, ...extra, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  res.json({
    success: true,
    message: "Menu item updated and sent for admin review",
    item: updated,
  });
});

export const setAvailability = asyncHandler(async (req, res) => {
  const user = getUser(req);
  const { active } = availabilitySchema.parse(req.body);
  const item = await findOwnedItem(String(req.params.id), user);

  if (item.status === "rejected") {
    throw ApiError.conflict("A rejected item cannot be changed. Edit it to resubmit.");
  }

  if (active) {
    if (item.status !== "inactive") {
      throw ApiError.conflict("This item is already active");
    }
    await assertWithinPlanLimit(user, item._id);
    const restored = item.statusBeforeInactive ?? "pending";
    const updated = await items().findOneAndUpdate(
      { _id: item._id },
      { $set: { status: restored, updatedAt: new Date() }, $unset: { statusBeforeInactive: "" } },
      { returnDocument: "after" }
    );
    return res.json({ success: true, message: "Menu item is now active", item: updated });
  }

  if (item.status === "inactive") {
    throw ApiError.conflict("This item is already inactive");
  }

  const updated = await items().findOneAndUpdate(
    { _id: item._id },
    {
      $set: {
        status: "inactive",
        statusBeforeInactive: item.status === "approved" ? "approved" : "pending",
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );
  res.json({ success: true, message: "Menu item is now inactive", item: updated });
});

export const deleteMyItem = asyncHandler(async (req, res) => {
  const item = await findOwnedItem(String(req.params.id), getUser(req));

  const activeOrders = await orders().countDocuments({
    itemId: String(item._id),
    status: { $in: ACTIVE_ORDER_STATUSES },
  });
  if (activeOrders > 0) {
    throw ApiError.conflict(
      "This item has pending or accepted orders. Handle those first, or set the item to inactive instead."
    );
  }

  await items().deleteOne({ _id: item._id });
  res.json({ success: true, message: "Menu item deleted" });
});