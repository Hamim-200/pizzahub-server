import type { ObjectId } from "mongodb";
import type { MenuCategory, MenuStatus } from "../constants/menu.js";

export interface MenuItemDoc {
  _id?: ObjectId;
  vendorId: string;
  itemName: string;
  category: MenuCategory;
  description: string;
  price: number;
  location: string;
  images: string[];
  status: MenuStatus;
  statusBeforeInactive?: "pending" | "approved";
  createdAt: Date;
  updatedAt: Date;
}