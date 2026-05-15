import type { Config } from "drizzle-kit";

const databaseUrl =
  process.env.DATABASE_URL ?? "postgres://quorum:quorum@localhost:5454/quorum";

export default {
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: { url: databaseUrl },
  verbose: true,
  strict: true,
} satisfies Config;
