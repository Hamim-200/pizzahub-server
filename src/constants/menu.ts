export const MENU_CATEGORIES = [
  "Classic Pizzas",
  "Vegetarian Pizzas",
  "Meat Lovers",
  "Specialty / Gourmet Pizzas",
  "Sides & Appetizers",
  "Beverages & Desserts",
] as const;

export type MenuCategory = (typeof MENU_CATEGORIES)[number];

export const MENU_STATUSES = ["pending", "approved", "rejected", "inactive"] as const;

export type MenuStatus = (typeof MENU_STATUSES)[number];

export const FREE_PLAN_ACTIVE_LIMIT = 3;

// Statuses that count toward the free plan limit.
export const ACTIVE_STATUSES: MenuStatus[] = ["pending", "approved"];