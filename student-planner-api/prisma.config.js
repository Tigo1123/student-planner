import "dotenv/config";
import { defineConfig } from "prisma/config";

// Used only by the Prisma CLI. The app connects through src/config/database.js.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Migrations hold a lock that a connection pooler can leave behind, so they connect directly.
  // Not `env("DIRECT_URL")`: that would also stop `prisma generate`, which needs no database.
  datasource: { url: process.env.DIRECT_URL },
});
