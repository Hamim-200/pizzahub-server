import type { ObjectId } from "mongodb";
import type { OrderStatus } from "../constants/order.js";

export interface OrderDoc {
  _id?: ObjectId;
  itemId: string;
  vendorId: string;
  customerId: string;
  deliveryDate: Date;
  deliveryAddress: string;
  message: string;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
}