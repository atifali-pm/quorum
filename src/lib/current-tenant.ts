import { cache } from "react";
import { eq } from "drizzle-orm";
import { memberships, tenants } from "@/db/schema/tenancy";
import { withSystem } from "@/db/tenant";

export type CurrentTenant = {
  id: string;
  name: string;
  slug: string;
  role: "admin" | "officer" | "counsel" | "viewer";
};

/**
 * Resolve the active tenant for a user. Phase 0 picks the first membership;
 * a real tenant switcher lands when a user belongs to more than one.
 *
 * Runs under withSystem because this is the bootstrap query that figures out
 * which tenant context to set in the first place. Every subsequent query in
 * the request goes through withTenant.
 */
export const getCurrentTenant = cache(
  async (userId: string): Promise<CurrentTenant | null> =>
    withSystem(async (tx) => {
      const rows = await tx
        .select({
          id: tenants.id,
          name: tenants.name,
          slug: tenants.slug,
          role: memberships.role,
        })
        .from(memberships)
        .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
        .where(eq(memberships.userId, userId))
        .limit(1);
      return rows[0] ?? null;
    }),
);
