// Server-only Prisma client (never import from a Client Component).
//
// Prisma 7 has no built-in query engine: the client talks to Postgres through
// a driver adapter. @prisma/adapter-pg + the pg driver work the same against
// local Postgres, Neon and any standard Postgres, so only DATABASE_URL
// changes between environments.
//
// The `.ts` extension on the generated client is required: Node resolves it,
// and Next.js/Turbopack accept it (the generated files import each other the
// same way).
import { PrismaClient } from "../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";

// Connections per process. The Supabase session pooler allows 15 in total, and
// pg's default of 10 lets two processes (dev server + tests, or two serverless
// instances) exhaust it: "EMAXCONNSESSION max clients reached".
const POOL_MAX = 5;

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
  }
  const adapter = new PrismaPg({ connectionString, max: POOL_MAX });
  return new PrismaClient({ adapter });
}

// One client per process. Next.js hot-reload re-imports modules, which would
// otherwise open a new connection pool each time, so cache it on globalThis
// in development.
const globalForPrisma = globalThis;

export const prisma = globalForPrisma.__devconnectPrisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__devconnectPrisma = prisma;
}
