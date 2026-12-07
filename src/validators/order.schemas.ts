import { z } from "zod";
import { ORDER_STATUSES } from "../constants/order.js";

// "2026-12-25" becomes a Date at midnight UTC. Rejects impossible dates like 2026-02-31.
const deliveryDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD")
  .refine((value) => {
    const d = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
  }, "Please enter a real date")
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

export const createOrderSchema = z.object({
  itemId: z.string().min(1, "Menu item is required"),
  deliveryDate,
  deliveryAddress: z.string().trim().min(5, "Delivery address is required").max(200),
  message: z.string().trim().max(500, "Instructions are too long").default(""),
});

export const orderQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});