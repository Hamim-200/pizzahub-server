import { Router } from "express";
import { verifyJWT } from "../middleware/verifyJWT.js";
import { requireRole } from "../middleware/requireRole.js";
import {
  cancelMyOrder,
  createOrder,
  customerStats,
  getMyOrder,
  listMyOrders,
} from "../controllers/customerOrder.controller.js";

const router = Router();

router.use(verifyJWT, requireRole("customer"));

router.post("/", createOrder);
router.get("/", listMyOrders);
router.get("/stats", customerStats); // must come before "/:id"
router.get("/:id", getMyOrder);
router.patch("/:id/cancel", cancelMyOrder);

export default router;