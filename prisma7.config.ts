import "dotenv/config"; // Prisma 7 mein .env apne aap load nahi hoti, ye line load karti hai
import { defineConfig, env } from "prisma/config";

// Prisma 7 ki central config. CLI (migrate, generate, db seed) isi ko padhta hai.
export default defineConfig({
  schema: "prisma/schema.prisma", // schema kahan hai
  migrations: {
    path: "prisma/migrations", // migrations kahan rakhne/dhoondhne hain
    seed: "node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON prisma/seed.mjs", // db seed pe kaunsi command chale
  },
  datasource: {
    url: env("DATABASE_URL"), // app runtime ki connection
    directUrl: env("DIRECT_URL"), // migrations ke liye direct connection
  },
});