import { app } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/database.js";
import { startNotificationSchedule } from "./modules/notifications/notifications.schedule.js";

try {
  await prisma.$connect();
} catch (error) {
  console.error("Student Planner API could not connect to PostgreSQL.", {
    name: error?.name || "DatabaseConnectionError",
  });
  process.exit(1);
}

const server = app.listen(env.PORT, () => {
  console.log(`Student Planner API listening on port ${env.PORT}.`);
});

const stopNotifications = startNotificationSchedule();

async function shutdown(signal) {
  console.log(`${signal} received. Shutting down.`);
  stopNotifications();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
