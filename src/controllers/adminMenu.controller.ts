import type { Filter } from "mongodb";
import { getDB } from "../config/db.js";
import type { MenuItemDoc } from "../types/menu.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { escapeRegex, parseObjectId } from "../utils/ids.js";
import { attachVendors } from "../utils/vendors.js";
import { adminMenuQuerySchema, adminStatusSchema } from "../validators/menu.schemas.js";

const items = () => getDB().collection<MenuItemDoc>("menuItems");

export const listAllItems = asyncHandler(async (req, res) => {
  const query = adminMenuQuerySchema.parse(req.query);

  const filter: Filter<MenuItemDoc> = {};
  if (query.status) filter.status = query.status;
  if (query.category) filter.category = query.category;
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ itemName: regex }, { location: regex }];
  }

  const [list, total] = await Promise.all([
    items()
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
    items().countDocuments(filter),
  ]);

  res.json({
    success: true,
    items: await attachVendors(list),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  });
});

export const setItemStatus = asyncHandler(async (req, res) => {
  const { status } = adminStatusSchema.parse(req.body);
  const oid = parseObjectId(String(req.params.id));
  if (!oid) throw ApiError.notFound("Menu item not found");

  const updated = await items().findOneAndUpdate(
    { _id: oid },
    { $set: { status, updatedAt: new Date() }, $unset: { statusBeforeInactive: "" } },
    { returnDocument: "after" }
  );
  if (!updated) throw ApiError.notFound("Menu item not found");

  res.json({ success: true, message: `Menu item marked as ${status}`, item: updated });
});

export const deleteAnyItem = asyncHandler(async (req, res) => {
  const oid = parseObjectId(String(req.params.id));
  if (!oid) throw ApiError.notFound("Menu item not found");

  const result = await items().deleteOne({ _id: oid });
  if (result.deletedCount === 0) throw ApiError.notFound("Menu item not found");

  res.json({ success: true, message: "Menu item deleted" });
});