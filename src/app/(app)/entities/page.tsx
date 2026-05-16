import Link from "next/link";
import { asc } from "drizzle-orm";
import { Network } from "lucide-react";
import { entities, relationships } from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { requireTenant } from "@/lib/require-tenant";
import { createEntity } from "./actions";

export const metadata = { title: "Entities" };

const entityTypeLabel: Record<string, string> = {
  corporation: "Corporation",
  llc: "LLC",
  lp: "LP",
  llp: "LLP",
  trust: "Trust",
  foundation: "Foundation",
  branch: "Branch",
};

const statusStyles: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-800 border-emerald-200",
  dissolved: "bg-rose-100 text-rose-800 border-rose-200",
  merged: "bg-amber-100 text-amber-800 border-amber-200",
  dormant: "bg-slate-200 text-slate-700 border-slate-300",
};

export default async function EntitiesListPage() {
  const { tenant } = await requireTenant();

  const rows = await withTenant(tenant.id, async (tx) =>
    tx
      .select({
        id: entities.id,
        name: entities.name,
        entityType: entities.entityType,
        jurisdiction: entities.jurisdiction,
        formedAt: entities.formedAt,
        status: entities.status,
      })
      .from(entities)
      .orderBy(asc(entities.name)),
  );

  const childCounts = await withTenant(tenant.id, async (tx) =>
    tx
      .select({
        parentId: relationships.parentId,
        childId: relationships.childId,
      })
      .from(relationships),
  );
  const subCount = new Map<string, number>();
  for (const r of childCounts) {
    subCount.set(r.parentId, (subCount.get(r.parentId) ?? 0) + 1);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
            Entities
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Corporate structure
          </h1>
          <p className="mt-2 text-sm text-[var(--foreground-muted)]">
            Parents, subsidiaries, branches, and trusts. Open one to manage
            officers, directors, and the share ledger.
          </p>
        </div>
        <Link
          href="/entities/graph"
          className="inline-flex items-center gap-2 rounded-md border bg-[var(--surface)] px-3 py-2 text-sm font-medium shadow-sm hover:bg-[var(--surface-muted)]"
        >
          <Network className="h-4 w-4" aria-hidden />
          View ownership graph
        </Link>
      </header>

      <div className="rounded-2xl border bg-[var(--surface)] overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[var(--surface-muted)]/60 text-xs uppercase tracking-wider text-[var(--foreground-muted)]">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Entity</th>
              <th className="text-left px-4 py-3 font-medium">Type</th>
              <th className="text-left px-4 py-3 font-medium">Jurisdiction</th>
              <th className="text-left px-4 py-3 font-medium">Formed</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="text-right px-4 py-3 font-medium">Subs</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-[var(--foreground-muted)]">
                  No entities yet. Add the first one below.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-t hover:bg-[var(--surface-muted)]/40 transition"
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/entities/${row.id}`}
                      className="font-medium text-[var(--foreground)] hover:text-[var(--accent)]"
                    >
                      {row.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-[var(--foreground-muted)]">
                    {entityTypeLabel[row.entityType] ?? row.entityType}
                  </td>
                  <td className="px-4 py-3 text-[var(--foreground-muted)]">
                    {row.jurisdiction}
                  </td>
                  <td className="px-4 py-3 text-[var(--foreground-muted)] tabular-nums">
                    {row.formedAt ?? ""}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${statusStyles[row.status] ?? statusStyles.dormant}`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-[var(--foreground-muted)] tabular-nums">
                    {subCount.get(row.id) ?? 0}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <CreateEntityCard />
    </div>
  );
}

function CreateEntityCard() {
  return (
    <details className="rounded-2xl border bg-[var(--surface)]">
      <summary className="cursor-pointer px-6 py-4 text-sm font-medium select-none">
        + Add entity
      </summary>
      <form
        action={createEntity}
        className="grid grid-cols-1 gap-4 border-t px-6 py-5 sm:grid-cols-2"
      >
        <FormField label="Legal name" name="name" required />
        <FormSelect
          label="Type"
          name="entityType"
          required
          options={[
            { value: "corporation", label: "Corporation" },
            { value: "llc", label: "LLC" },
            { value: "lp", label: "LP" },
            { value: "llp", label: "LLP" },
            { value: "trust", label: "Trust" },
            { value: "foundation", label: "Foundation" },
            { value: "branch", label: "Branch" },
          ]}
        />
        <FormField
          label="Jurisdiction"
          name="jurisdiction"
          required
          placeholder="Delaware, USA"
        />
        <FormField label="Formed on" name="formedAt" type="date" />
        <FormSelect
          label="Status"
          name="status"
          options={[
            { value: "active", label: "Active" },
            { value: "dormant", label: "Dormant" },
            { value: "dissolved", label: "Dissolved" },
            { value: "merged", label: "Merged" },
          ]}
        />
        <FormField label="Notes" name="notes" className="sm:col-span-2" />
        <div className="sm:col-span-2 flex justify-end">
          <button
            type="submit"
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
          >
            Create entity
          </button>
        </div>
      </form>
    </details>
  );
}

function FormField({
  label,
  name,
  type = "text",
  required,
  placeholder,
  className,
  defaultValue,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  className?: string;
  defaultValue?: string;
}) {
  return (
    <label className={`block text-sm ${className ?? ""}`}>
      <span className="font-medium">{label}</span>
      <input
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        defaultValue={defaultValue}
        className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
      />
    </label>
  );
}

function FormSelect({
  label,
  name,
  options,
  required,
  defaultValue,
  className,
}: {
  label: string;
  name: string;
  options: { value: string; label: string }[];
  required?: boolean;
  defaultValue?: string;
  className?: string;
}) {
  return (
    <label className={`block text-sm ${className ?? ""}`}>
      <span className="font-medium">{label}</span>
      <select
        name={name}
        required={required}
        defaultValue={defaultValue}
        className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
