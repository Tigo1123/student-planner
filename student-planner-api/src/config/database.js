import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";

const globalForPrisma = globalThis;

function createClient() {
  const adapter = new PrismaPg({
    connectionString: env.DATABASE_URL,
    // The driver waits forever by default. Fail instead, but leave time for a sleeping database to wake.
    connectionTimeoutMillis: 15_000,
  }, {
    schema: new URL(env.DATABASE_URL).searchParams.get("schema") ?? undefined,
    // The database closes idle connections when it sleeps. Without a handler that could stop the API.
    onPoolError: (error) => console.error("An idle database connection was closed.", { name: error?.name || "Error" }),
  });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.__studentPlannerPrisma
  ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__studentPlannerPrisma = prisma;
}
