import { requireInput } from "../../utils/apiValidation.js";
import { forgotPasswordSchema, loginSchema } from "./auth.validation.js";
import { forgotPassword, completePasswordReset } from "./passwordRecovery.controller.js";
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  forgotPasswordEmailRateLimit, forgotPasswordRateLimit, loginEmailAndIpRateLimit, loginEmailRateLimit,
  loginRateLimit, registerRateLimit, resetPasswordRateLimit,
} from "../../middleware/rateLimit.js";
import { login, logout, me, register } from "./auth.controller.js";

export const authRouter = Router();

// Runs before the email limits, so they count the same normalized email that is looked up.
const normalizeBody = (schema, message) => (req, _res, next) => {
  req.body = requireInput(schema, req.body, message);
  next();
};

// Recovery proves identity with the emailed reset token, never a JWT session.
authRouter.post("/forgot-password", forgotPasswordRateLimit, normalizeBody(forgotPasswordSchema), forgotPasswordEmailRateLimit, forgotPassword);
authRouter.post("/reset-password", resetPasswordRateLimit, completePasswordReset);

authRouter.post("/register", registerRateLimit, register);
authRouter.post("/login", loginRateLimit, normalizeBody(loginSchema, "Please correct the highlighted fields."), loginEmailAndIpRateLimit, loginEmailRateLimit, login);
authRouter.post("/logout", logout);
authRouter.get("/me", requireAuth, me);
