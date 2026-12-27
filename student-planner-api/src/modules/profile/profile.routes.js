import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { uploadRateLimit } from "../../middleware/rateLimit.js";
import { deleteCurrentAvatar, getAvatarImage, getCurrentProfile, patchCurrentProfile, postAvatar } from "./profile.controller.js";
import { parseAvatar } from "./profile.upload.js";

export const profileRouter = Router();
profileRouter.get("/avatars/:publicId", getAvatarImage);
profileRouter.use(requireAuth);
profileRouter.get("/me", getCurrentProfile);
profileRouter.patch("/me", patchCurrentProfile);
profileRouter.post("/me/avatar", uploadRateLimit, parseAvatar, postAvatar);
profileRouter.delete("/me/avatar", deleteCurrentAvatar);
