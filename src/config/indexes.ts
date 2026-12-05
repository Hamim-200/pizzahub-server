import { getDB } from "./db.js";

export async function ensureIndexes() {
  const db = getDB();

  await db.collection("menuItems").createIndexes([
    { key: { status: 1, createdAt: -1 }, name: "public_newest" },
    { key: { status: 1, category: 1 }, name: "public_category" },
    { key: { status: 1, price: 1 }, name: "public_price" },
    { key: { vendorId: 1, createdAt: -1 }, name: "vendor_items" },
  ]);

  await db.collection("orders").createIndexes([
    { key: { customerId: 1, createdAt: -1 }, name: "customer_orders" },
    { key: { vendorId: 1, createdAt: -1 }, name: "vendor_orders" },
    { key: { vendorId: 1, status: 1 }, name: "vendor_status" },
    { key: { itemId: 1, customerId: 1, deliveryDate: 1 }, name: "duplicate_check" },
  ]);

  await db.collection("transactions").createIndexes([
    { key: { stripeSessionId: 1 }, name: "unique_session", unique: true },
    { key: { vendorId: 1, createdAt: -1 }, name: "vendor_transactions" },
  ]);

  console.log("MongoDB indexes are ready");
}