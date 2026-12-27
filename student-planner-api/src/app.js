import { onboardingRouter } from "./modules/onboarding/onboarding.routes.js";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { env } from "./config/env.js";
import { createRenderTrustProxy } from "./config/trustProxy.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { plannerRouter } from "./modules/planner/planner.routes.js";
import { verifyRequestOrigin } from "./middleware/verifyRequestOrigin.js";
import { coursesRouter } from "./modules/courses/courses.routes.js";
import { assignmentsRouter } from "./modules/assignments/assignments.routes.js";
import { examsRouter } from "./modules/exams/exams.routes.js";
import { scheduleRouter } from "./modules/schedule/schedule.routes.js";
import { remindersRouter } from "./modules/reminders/reminders.routes.js";
import { notificationsRouter } from "./modules/notifications/notifications.routes.js";
import { deadlinesRouter } from "./modules/deadlines/deadlines.routes.js";
import { academicRouter } from "./modules/academic/academic.routes.js";
import { profileRouter } from "./modules/profile/profile.routes.js";

// PostgreSQL text cannot store a null character, so treat it as unreadable input.
function rejectNullCharacters(_key, value) {
  if (typeof value === "string" && value.includes("\0")) throw new SyntaxError("Null characters are not allowed.");
  return value;
}

export const app = express();

app.disable("x-powered-by");
if (env.NODE_ENV === "production") app.set("trust proxy", createRenderTrustProxy());
app.use(helmet());
app.use(cors({
  origin: env.FRONTEND_ORIGIN,
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type"],
}));
app.use(express.json({ limit: "256kb", reviver: rejectNullCharacters }));
app.use(cookieParser());
app.use(verifyRequestOrigin);

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});
// Unknown auth URLs must not fall through to the authenticated /api planner router.
app.use("/api/auth", authRouter, notFound);
app.use("/api/onboarding", onboardingRouter);
app.use("/api/users", profileRouter);
app.use("/api/courses", coursesRouter);
app.use("/api/assignments", assignmentsRouter);
app.use("/api/exams", examsRouter);
app.use("/api/schedule", scheduleRouter);
app.use("/api/reminders", remindersRouter);
app.use("/api/deadlines", deadlinesRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/academic", academicRouter);
app.use("/api", plannerRouter);

app.use(notFound);
app.use(errorHandler);
