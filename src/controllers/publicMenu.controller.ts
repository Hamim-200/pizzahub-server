import type { Filter, Sort } from "mongodb";
import { getDB } from "../config/db.js";
import { MENU_CATEGORIES } from "../constants/menu.js";
import type { MenuItemDoc } from "../types/menu.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { escapeRegex, parseObjectId } from "../utils/ids.js";
import { isPremiumActive } from "../utils/premium.js";
import { getUser } from "../utils/requestUser.js";
import { attachVendors } from "../utils/vendors.js";
import { browseQuerySchema, featuredQuerySchema } from "../validators/browse.schemas.js";

const items = () => getDB().collection<MenuItemDoc>("menuItems");

// Defined once, so no public endpoint can ever show a pending or rejected item.
const PUBLIC_FILTER = { status: "approved" } as const;

const SORTS: Record<string, Sort> = {
  newest: { createdAt: -1 },
  price_asc: { price: 1, createdAt: -1 },
  price_desc: { price: -1, createdAt: -1 },
};

export const browseMenu = asyncHandler(async (req, res) => {
  const q = browseQuerySchema.parse(req.query);

  const filter: Filter<MenuItemDoc> = { ...PUBLIC_FILTER };

  if (q.category) filter.category = q.category;
  if (q.location) filter.location = new RegExp(escapeRegex(q.location), "i");
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    filter.price = {
      ...(q.minPrice !== undefined ? { $gte: q.minPrice } : {}),
      ...(q.maxPrice !== undefined ? { $lte: q.maxPrice } : {}),
    };
  }
  if (q.search) {
    const regex = new RegExp(escapeRegex(q.search), "i");
    filter.$or = [
      { itemName: regex },
      { description: regex },
      { location: regex },
      { category: regex },
    ];
  }

  const [list, total] = await Promise.all([
    items()
      .find(filter)
      .sort(SORTS[q.sort])
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .toArray(),
    items().countDocuments(filter),
  ]);

  res.json({
    success: true,
    items: await attachVendors(list),
    pagination: {
      page: q.page,
      limit: q.limit,
      total,
      totalPages: Math.ceil(total / q.limit),
    },
  });
});

// Featured: Premium vendors' items first, then the newest items fill the rest.
export const featuredItems = asyncHandler(async (req, res) => {
  const { limit } = featuredQuerySchema.parse(req.query);

  // Take a larger pool of newest items, then put Premium vendors first.
  const pool = await items()
    .find(PUBLIC_FILTER)
    .sort({ createdAt: -1 })
    .limit(60)
    .toArray();

  const withVendors = await attachVendors(pool);
  const premium = withVendors.filter((item) => item.vendor?.isPremium);
  const regular = withVendors.filter((item) => !item.vendor?.isPremium);

  res.json({ success: true, items: [...premium, ...regular].slice(0, limit) });
});

export const categoryCounts = asyncHandler(async (_req, res) => {
  const rows = await items()
    .aggregate<{ _id: string; count: number }>([
      { $match: PUBLIC_FILTER },
      { $group: { _id: "$category", count: { $sum: 1 } } },
    ])
    .toArray();

  const counts = new Map(rows.map((r) => [r._id, r.count]));
  res.json({
    success: true,
    categories: MENU_CATEGORIES.map((name) => ({ name, count: counts.get(name) ?? 0 })),
  });
});

export const locationList = asyncHandler(async (_req, res) => {
  const locations = await items().distinct("location", PUBLIC_FILTER);
  locations.sort((a, b) => a.localeCompare(b));
  res.json({ success: true, locations });
});

// Needs login. Hidden items return 404 unless the viewer owns it or is admin.
export const getItemDetails = asyncHandler(async (req, res) => {
  const user = getUser(req);
  const oid = parseObjectId(String(req.params.id));
  if (!oid) throw ApiError.notFound("Menu item not found");

  const item = await items().findOne({ _id: oid });
  if (!item) throw ApiError.notFound("Menu item not found");

  const isPublic = item.status === "approved";
  const canPreview = user.role === "admin" || item.vendorId === user.id;
  if (!isPublic && !canPreview) throw ApiError.notFound("Menu item not found");

  const [withVendor] = await attachVendors([item]);

  res.json({
    success: true,
    item: withVendor,
    // A hint for the interface. The real order rules are enforced when ordering.
    canOrder: isPublic && user.role === "customer",
  });
});

export { isPremiumActive };