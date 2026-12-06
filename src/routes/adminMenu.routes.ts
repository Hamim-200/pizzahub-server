import { Router } from "express";
import { verifyJWT } from "../middleware/verifyJWT.js";
import { requireRole } from "../middleware/requireRole.js";
import {
  deleteAnyItem,
  listAllItems,
  setItemStatus,
} from "../controllers/adminMenu.controller.js";

const router = Router();

router.use(verifyJWT, requireRole("admin"));

router.get("/", listAllItems);
router.patch("/:id/status", setItemStatus);
router.delete("/:id", deleteAnyItem);

export default router;