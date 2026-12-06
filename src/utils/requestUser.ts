import type { Request } from "express";
import type { AuthUser } from "../types/auth.js";
import { ApiError } from "./ApiError.js";

export function getUser(req: Request): AuthUser {
  if (!req.user) throw ApiError.unauthorized();
  return req.user;
}