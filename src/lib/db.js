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
import { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";
import { runtimeDatabaseUrl } from "./pooler-url.js";

// Connections per process. Many serverless copies run at once, so keep it small;
// the pooler shares the real database connections between them (pooler-url.js).
const POOL_MAX = 5;

// Opening a connection takes several round trips, over a second from far away,
// and pg closes idle ones after 10s: nearly every click would pay that again. So
// a long-running server keeps them. On Vercel, next to the database, reopening
// is quick and many copies share the pooler, so there they are let go.
const IDLE_MS = process.env.VERCEL ? 10_000 : 5 * 60_000;
const CONNECT_TIMEOUT_MS = 15_000; // fail instead of waiting forever

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
  }
  const adapter = new PrismaPg({
    connectionString: runtimeDatabaseUrl(connectionString),
    max: POOL_MAX,
    idleTimeoutMillis: IDLE_MS,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    keepAlive: true,
  });
  return new PrismaClient({ adapter });
}

// One client per process. Next.js hot-reload re-imports modules, which would
// otherwise open a new connection pool each time, so cache it on globalThis
// in development. Cached per schema and settings: after a migration, a running dev
// server would otherwise keep a client that doesn't know the new tables, and
// every query that uses them fails until it is restarted.
const cacheKey = JSON.stringify([
  Object.entries(Prisma).filter(([name]) => /ModelName|FieldEnum$/.test(name)),
  runtimeDatabaseUrl(process.env.DATABASE_URL ?? ""),
  IDLE_MS,
]);
const cached = globalThis.__devconnectDb;

export const prisma = cached?.key === cacheKey ? cached.client : createPrismaClient();

if (process.env.NODE_ENV !== "production" && cached?.client !== prisma) {
  globalThis.__devconnectDb = { key: cacheKey, client: prisma };
  cached?.client.$disconnect().catch(() => {}); // free the old one's connections
}
