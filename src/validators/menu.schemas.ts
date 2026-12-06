import { z } from "zod";
import { MENU_CATEGORIES, MENU_STATUSES } from "../constants/menu.js";

// Only accept images hosted on ImgBB.
const imgbbUrl = z
    .string()
    .url("Image must be a valid URL")
    .refine((value) => {
        try {
            const url = new URL(value);
            return (
                url.protocol === "https:" &&
                (url.hostname === "ibb.co" || url.hostname.endsWith(".ibb.co"))
            );
        } catch {
            return false;
        }
    }, "Images must be uploaded through PizzaHub (ImgBB links only)");

export const createMenuItemSchema = z.object({
    itemName: z.string().trim().min(3, "Name must be at least 3 characters").max(100),
    category: z.enum(MENU_CATEGORIES, { error: "Please choose a valid category" }),
    description: z
        .string()
        .trim()
        .min(15, "Description must be at least 15 characters")
        .max(1500),
    price: z.coerce.number().positive("Price must be greater than 0").max(100000),
    location: z.string().trim().min(2, "Location is required").max(100),
    images: z.array(imgbbUrl).min(1, "Add at least 1 image").max(4, "Maximum 4 images"),
});

export const updateMenuItemSchema = createMenuItemSchema
    .partial()
    .refine((data) => Object.keys(data).length > 0, "Provide at least one field to update");

export const availabilitySchema = z.object({ active: z.boolean() });

export const adminStatusSchema = z.object({ status: z.enum(MENU_STATUSES) });

export const adminMenuQuerySchema = z.object({
    search: z.string().trim().optional(),
    status: z.enum(MENU_STATUSES).optional(),
    category: z.enum(MENU_CATEGORIES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
});