import Link from "next/link";
import { asc } from "drizzle-orm";
import { entities, relationships } from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { OwnershipGraph } from "@/components/ownership-graph";
import { requireTenant } from "@/lib/require-tenant";

export const metadata = { title: "Ownership graph" };

export default async function GraphPage() {
  const { tenant } = await requireTenant();

  const [entityRows, edgeRows] = await withTenant(tenant.id, async (tx) => {
    const e = await tx
      .select({
        id: entities.id,
        name: entities.name,
        entityType: entities.entityType,
        jurisdiction: entities.jurisdiction,
        status: entities.status,
      })
      .from(entities)
      .orderBy(asc(entities.name));

    const r = await tx
      .select({
        id: relationships.id,
        parentId: relationships.parentId,
        childId: relationships.childId,
        kind: relationships.kind,
        ownershipPct: relationships.ownershipPct,
      })
      .from(relationships);

    return [e, r] as const;
  });

  const jurisdictionCount = new Set(entityRows.map((e) => e.jurisdiction)).size;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs">
            <Link
              href="/entities"
              className="text-[var(--foreground-muted)] hover:text-[var(--accent)]"
            >
              Entities
            </Link>
            <span className="text-[var(--foreground-muted)]">/</span>
            <span className="text-[var(--foreground-muted)]">Graph</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Ownership graph
          </h1>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            {entityRows.length} entities across {jurisdictionCount} jurisdiction
            {jurisdictionCount === 1 ? "" : "s"}. Solid edges are subsidiaries
            and branches; dashed edges are affiliates. Edge labels show the
            ownership percentage.
          </p>
        </div>
        <Link
          href="/entities"
          className="rounded-md border bg-[var(--surface)] px-3 py-2 text-sm font-medium shadow-sm hover:bg-[var(--surface-muted)]"
        >
          Back to list
        </Link>
      </header>

      {entityRows.length === 0 ? (
        <div className="rounded-2xl border bg-[var(--surface)] p-10 text-center text-sm text-[var(--foreground-muted)]">
          No entities yet. Add a few from the entities page to populate the
          graph.
        </div>
      ) : (
        <OwnershipGraph entities={entityRows} edges={edgeRows} />
      )}
    </div>
  );
}
