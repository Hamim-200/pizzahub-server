import { getDB } from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getUser } from "../utils/requestUser.js";
import { userIdFilter, type UserIdRow } from "../utils/userFilter.js";
import { onboardingSchema } from "../validators/user.schemas.js";

interface UserRow extends UserIdRow {
  roleSelected?: boolean;
}

export const completeOnboarding = asyncHandler(async (req, res) => {
  const user = getUser(req);

  if (user.role === "admin") {
    throw ApiError.forbidden("Admin accounts do not need this step");
  }

  const { role, businessName } = onboardingSchema.parse(req.body);

  const users = getDB().collection<UserRow>("users");
  const existing = await users.findOne(userIdFilter(user.id));
  if (!existing) throw ApiError.notFound("User not found");

  // The role can be chosen only once, and only for brand new accounts.
  if (existing.roleSelected !== false) {
    throw ApiError.conflict("Your account type has already been chosen");
  }

  await users.updateOne(userIdFilter(user.id), {
    $set: {
      role,
      roleSelected: true,
      ...(role === "vendor" ? { businessName } : {}),
      updatedAt: new Date(),
    },
  });

  res.json({ success: true, message: "Account type saved", role });
});