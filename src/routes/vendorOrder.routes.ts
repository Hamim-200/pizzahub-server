import { Router } from "express";
import { verifyJWT } from "../middleware/verifyJWT.js";
import { requireRole } from "../middleware/requireRole.js";
import {
  acceptOrder,
  listVendorOrders,
  rejectOrder,
} from "../controllers/vendorOrder.controller.js";

const router = Router();

router.use(verifyJWT, requireRole("vendor"));

router.get("/", listVendorOrders);
router.patch("/:id/accept", acceptOrder);
router.patch("/:id/reject", rejectOrder);

export default router;