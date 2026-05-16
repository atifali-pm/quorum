import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { entities, resolutions } from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { requireTenant } from "@/lib/require-tenant";

export const metadata = { title: "Resolutions" };

const kindLabel: Record<string, string> = {
  board: "Board",
  shareholder: "Shareholder",
  written_consent: "Written consent",
  officer_consent: "Officer consent",
  unanimous_written_consent: "Unanimous written consent",
};

const statusStyles: Record<string, string> = {
  draft: "bg-amber-100 text-amber-800 border-amber-200",
  under_review: "bg-blue-100 text-blue-800 border-blue-200",
  finalized: "bg-emerald-100 text-emerald-800 border-emerald-200",
  filed: "bg-slate-100 text-slate-700 border-slate-300",
};

export default async function ResolutionsListPage() {
  const { tenant } = await requireTenant();

  const rows = await withTenant(tenant.id, async (tx) =>
    tx
      .select({
        id: resolutions.id,
        title: resolutions.title,
        kind: resolutions.kind,
        status: resolutions.status,
        modelUsed: resolutions.modelUsed,
        createdAt: resolutions.createdAt,
        entityName: entities.name,
        entityId: entities.id,
      })
      .from(resolutions)
      .innerJoin(entities, eq(entities.id, resolutions.entityId))
      .orderBy(desc(resolutions.createdAt))
      .limit(100),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
            Resolutions
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Board and shareholder resolutions
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-[var(--foreground-muted)]">
            Quorum drafts resolutions from a prompt, citing relevant clauses
            from prior resolutions in the vault. Every draft persists for
            review and reuse as retrieval context for the next one.
          </p>
        </div>
        <Link
          href="/resolutions/new"
          className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-[var(--accent-hover)]"
        >
          + Draft a resolution
        </Link>
      </header>

      <div className="rounded-2xl border bg-[var(--surface)] overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[var(--surface-muted)]/60 text-xs uppercase tracking-wider text-[var(--foreground-muted)]">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Title</th>
              <th className="text-left px-4 py-3 font-medium">Entity</th>
              <th className="text-left px-4 py-3 font-medium">Kind</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="text-left px-4 py-3 font-medium">Model</th>
              <th className="text-right px-4 py-3 font-medium">Drafted</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-sm text-[var(--foreground-muted)]"
                >
                  No resolutions yet. Draft one above.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr
                  key={r.id}
                  className="border-t hover:bg-[var(--surface-muted)]/40 transition"
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/resolutions/${r.id}`}
                      className="font-medium hover:text-[var(--accent)]"
                    >
                      {r.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-[var(--foreground-muted)]">
                    <Link
                      href={`/entities/${r.entityId}`}
                      className="hover:text-[var(--accent)]"
                    >
                      {r.entityName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-[var(--foreground-muted)]">
                    {kindLabel[r.kind] ?? r.kind}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${statusStyles[r.status] ?? statusStyles.draft}`}
                    >
                      {r.status.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[var(--foreground-muted)] text-xs font-mono">
                    {r.modelUsed ?? ""}
                  </td>
                  <td className="px-4 py-3 text-right text-[var(--foreground-muted)] tabular-nums">
                    {r.createdAt.toISOString().slice(0, 10)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
