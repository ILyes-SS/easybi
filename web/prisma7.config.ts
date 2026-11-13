// Configuration for the Prisma command line (migrations, client generation).
import { defineConfig } from "prisma/config";

// The Prisma CLI does not read .env by itself; Node's built-in loader does it.
process.loadEnvFile(".env");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL },
});
