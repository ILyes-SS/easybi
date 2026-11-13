import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// In development Next.js reloads modules on every change. Keeping the client
// on `globalThis` avoids opening a new database connection pool each time.
const globalForPrisma = globalThis as { prisma?: PrismaClient };

/** The single database client of the app. Only `src/lib/db/*` should import it. */
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
