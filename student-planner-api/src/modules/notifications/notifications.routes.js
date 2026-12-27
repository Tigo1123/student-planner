import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { testNotificationRateLimit } from "../../middleware/rateLimit.js";
import { isPushServiceUrl, pushPublicKey } from "../../services/push.js";
import { requireInput } from "../../utils/apiValidation.js";
import { HttpError } from "../../utils/httpError.js";
import { notifyUser, removeSubscription, saveSubscription } from "./notifications.service.js";

const isTimeZone = (value) => {
  try {
    return Boolean(new Intl.DateTimeFormat("en", { timeZone: value }));
  } catch {
    return false;
  }
};
const endpoint = z.string().max(2000).refine(isPushServiceUrl, "This browser’s notification service is not supported.");
const key = (length) => z.string().regex(/^[\w-]+={0,2}$/).refine((value) => Buffer.from(value, "base64url").length === length, "The notification key is not valid.");
const subscriptionSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: key(65), auth: key(16) }).strict(),
  timeZone: z.string().max(64).refine(isTimeZone, "The time zone is not valid."),
}).strict();

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);
notificationsRouter.get("/key", (_request, response) => {
  response.json({ publicKey: pushPublicKey });
});
notificationsRouter.post("/subscription", async (request, response) => {
  await saveSubscription(request.auth.userId, requireInput(subscriptionSchema, request.body));
  response.status(204).end();
});
notificationsRouter.delete("/subscription", async (request, response) => {
  await removeSubscription(request.auth.userId, requireInput(z.object({ endpoint }).strict(), request.body).endpoint);
  response.status(204).end();
});
notificationsRouter.post("/test", testNotificationRateLimit, async (request, response) => {
  const sent = await notifyUser(request.auth.userId, {
    title: "Notifications are on", body: "You’ll get your deadlines, exams, tasks and events here.", url: "/app/deadlines", tag: "test",
  });
  if (!sent) throw new HttpError(502, "NOTIFICATION_FAILED", "The notification could not be sent. Turn notifications off and on, then try again.");
  response.status(204).end();
});
