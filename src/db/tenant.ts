import { sql } from "drizzle-orm";
import { db } from "./client";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Run `cb` inside a transaction whose session has `app.current_tenant` set.
 * Postgres RLS policies on tenant-scoped tables read this setting to filter
 * rows, so every tenant-scoped read or write MUST go through this helper.
 *
 * Drizzle's connection pool does not bind a session to a request, so a
 * top-level `SET LOCAL` outside a transaction would leak across pool clients.
 * Wrapping in a transaction confines the setting to one logical request.
 */
export async function withTenant<T>(
  tenantId: string,
  cb: (tx: Tx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.current_tenant', ${tenantId}, true)`);
    return cb(tx);
  });
}

/**
 * Escape hatch for system-level work (auth callbacks, cron jobs) that must
 * intentionally bypass tenant filtering. Use sparingly and never in code
 * paths reached by an end-user request.
 */
export async function withSystem<T>(cb: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
    return cb(tx);
  });
}
