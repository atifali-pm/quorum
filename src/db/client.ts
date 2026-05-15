import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const databaseUrl =
  process.env.DATABASE_URL ?? "postgres://quorum:quorum@localhost:5454/quorum";

declare global {
  // eslint-disable-next-line no-var
  var __quorumPg: ReturnType<typeof postgres> | undefined;
}

const client =
  globalThis.__quorumPg ??
  postgres(databaseUrl, {
    max: 10,
    prepare: false,
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__quorumPg = client;
}

export const db = drizzle(client, { schema });
export const pg = client;
export type Database = typeof db;
