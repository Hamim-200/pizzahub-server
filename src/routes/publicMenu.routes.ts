import { Router } from "express";
import { verifyJWT } from "../middleware/verifyJWT.js";
import {
  browseMenu,
  categoryCounts,
  featuredItems,
  getItemDetails,
  locationList,
} from "../controllers/publicMenu.controller.js";

const router = Router();

// Public (no login)
router.get("/", browseMenu);
router.get("/featured", featuredItems);
router.get("/categories", categoryCounts);
router.get("/locations", locationList);

// Private (login required). Keep this LAST so "/featured" is not read as an id.
router.get("/:id", verifyJWT, getItemDetails);

export default router;