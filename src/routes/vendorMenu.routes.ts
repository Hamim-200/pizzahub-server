import { Router } from "express";
import { verifyJWT } from "../middleware/verifyJWT.js";
import { requireRole } from "../middleware/requireRole.js";
import {
  createMenuItem,
  deleteMyItem,
  getMyItem,
  listMyItems,
  setAvailability,
  updateMyItem,
} from "../controllers/vendorMenu.controller.js";

const router = Router();

// Every route here: logged in and vendor only.
router.use(verifyJWT, requireRole("vendor"));

router.post("/", createMenuItem);
router.get("/", listMyItems);
router.get("/:id", getMyItem);
router.patch("/:id", updateMyItem);
router.patch("/:id/availability", setAvailability);
router.delete("/:id", deleteMyItem);

export default router;