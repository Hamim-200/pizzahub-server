import type { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";
import type { MenuItemDoc } from "../types/menu.js";
import type { OrderDoc } from "../types/order.js";
import { parseObjectId } from "./ids.js";
import { attachVendors, type VendorSummary } from "./vendors.js";

export interface ItemSummary {
  id: string;
  itemName: string;
  category: string;
  price: number;
  location: string;
  image: string | null;
}

export interface CustomerSummary {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

interface CustomerRow {
  _id: ObjectId | string;
  name: string;
  email: string;
  image?: string | null;
}

export type OrderView = OrderDoc & {
  item: ItemSummary | null;
  vendor: VendorSummary | null;
  customer: CustomerSummary | null;
};

export async function enrichOrders(
  list: OrderDoc[],
  options: { includeCustomer: boolean }
): Promise<OrderView[]> {
  if (list.length === 0) return [];

  // 1. Menu items
  const itemOids = [...new Set(list.map((o) => o.itemId))]
    .map((id) => parseObjectId(id))
    .filter((oid): oid is ObjectId => oid !== null);

  const itemRows = await getDB()
    .collection<MenuItemDoc>("menuItems")
    .find({ _id: { $in: itemOids } })
    .toArray();

  const itemMap = new Map<string, ItemSummary>();
  for (const i of itemRows) {
    itemMap.set(String(i._id), {
      id: String(i._id),
      itemName: i.itemName,
      category: i.category,
      price: i.price,
      location: i.location,
      image: i.images[0] ?? null,
    });
  }

  // 2. Vendors (safe info, no email)
  const withVendors = await attachVendors(list);

  // 3. Customers (only when the viewer is the vendor)
  const customerMap = new Map<string, CustomerSummary>();
  if (options.includeCustomer) {
    const ids = [...new Set(list.map((o) => o.customerId))];
    const lookup: Array<ObjectId | string> = ids.flatMap((id) => {
      const oid = parseObjectId(id);
      return oid ? [oid, id] : [id];
    });

    const rows = await getDB()
      .collection<CustomerRow>("users")
      .find({ _id: { $in: lookup } }, { projection: { name: 1, email: 1, image: 1 } })
      .toArray();

    for (const u of rows) {
      customerMap.set(String(u._id), {
        id: String(u._id),
        name: u.name,
        email: u.email,
        image: u.image ?? null,
      });
    }
  }

  return withVendors.map((o) => ({
    ...o,
    item: itemMap.get(o.itemId) ?? null,
    customer: customerMap.get(o.customerId) ?? null,
  }));
}