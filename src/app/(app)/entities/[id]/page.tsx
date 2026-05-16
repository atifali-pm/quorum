import { notFound } from "next/navigation";
import Link from "next/link";
import { asc, eq, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  directors,
  entities,
  officers,
  relationships,
  shareLedger,
} from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { Field, Select, Checkbox } from "@/components/form-controls";
import { requireTenant } from "@/lib/require-tenant";
import {
  createDirector,
  createOfficer,
  createRelationship,
  createShareEntry,
  deleteDirector,
  deleteEntity,
  deleteOfficer,
  deleteRelationship,
  deleteShareEntry,
  updateEntity,
} from "../actions";

export const metadata = { title: "Entity detail" };

const entityTypeOptions = [
  { value: "corporation", label: "Corporation" },
  { value: "llc", label: "LLC" },
  { value: "lp", label: "LP" },
  { value: "llp", label: "LLP" },
  { value: "trust", label: "Trust" },
  { value: "foundation", label: "Foundation" },
  { value: "branch", label: "Branch" },
];

const statusOptions = [
  { value: "active", label: "Active" },
  { value: "dormant", label: "Dormant" },
  { value: "dissolved", label: "Dissolved" },
  { value: "merged", label: "Merged" },
];

const relationshipKindOptions = [
  { value: "subsidiary", label: "Subsidiary" },
  { value: "branch", label: "Branch" },
  { value: "affiliate", label: "Affiliate" },
];

export default async function EntityDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const { tenant } = await requireTenant();
  const entityId = params.id;

  const parentEdge = alias(relationships, "parent_edge");
  const childEdge = alias(relationships, "child_edge");
  const parentEntity = alias(entities, "parent_entity");
  const childEntity = alias(entities, "child_entity");

  const result = await withTenant(tenant.id, async (tx) => {
    const [entityRow] = await tx
      .select()
      .from(entities)
      .where(eq(entities.id, entityId))
      .limit(1);

    if (!entityRow) {
      return null;
    }

    const officerRows = await tx
      .select()
      .from(officers)
      .where(eq(officers.entityId, entityId))
      .orderBy(asc(officers.title));

    const directorRows = await tx
      .select()
      .from(directors)
      .where(eq(directors.entityId, entityId))
      .orderBy(asc(directors.name));

    const shareRows = await tx
      .select()
      .from(shareLedger)
      .where(eq(shareLedger.entityId, entityId))
      .orderBy(asc(shareLedger.shareClass));

    const parentEdges = await tx
      .select({
        id: parentEdge.id,
        parentId: parentEdge.parentId,
        kind: parentEdge.kind,
        ownershipPct: parentEdge.ownershipPct,
        parentName: parentEntity.name,
      })
      .from(parentEdge)
      .innerJoin(parentEntity, eq(parentEntity.id, parentEdge.parentId))
      .where(eq(parentEdge.childId, entityId));

    const childEdges = await tx
      .select({
        id: childEdge.id,
        childId: childEdge.childId,
        kind: childEdge.kind,
        ownershipPct: childEdge.ownershipPct,
        childName: childEntity.name,
      })
      .from(childEdge)
      .innerJoin(childEntity, eq(childEntity.id, childEdge.childId))
      .where(eq(childEdge.parentId, entityId));

    const siblings = await tx
      .select({ id: entities.id, name: entities.name })
      .from(entities)
      .where(ne(entities.id, entityId))
      .orderBy(asc(entities.name));

    return {
      entity: entityRow,
      officerRows,
      directorRows,
      shareRows,
      parentEdges,
      childEdges,
      siblings,
    };
  });

  if (!result) notFound();
  const {
    entity,
    officerRows,
    directorRows,
    shareRows,
    parentEdges,
    childEdges,
    siblings,
  } = result;

  const updateEntityBound = updateEntity.bind(null, entityId);
  const deleteEntityBound = deleteEntity.bind(null, entityId);

  const shareTotal = shareRows.reduce((s, r) => s + Number(r.shares), 0);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/entities"
            className="text-[var(--foreground-muted)] hover:text-[var(--accent)]"
          >
            Entities
          </Link>
          <span className="text-[var(--foreground-muted)]">/</span>
          <span className="text-[var(--foreground-muted)]">{entity.name}</span>
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          {entity.name}
        </h1>
        <p className="mt-1 text-sm text-[var(--foreground-muted)]">
          {entityTypeOptions.find((o) => o.value === entity.entityType)?.label}{" "}
          · {entity.jurisdiction}
          {entity.formedAt ? ` · formed ${entity.formedAt}` : ""}
        </p>
      </header>

      <Section title="Ownership">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
              Owned by
            </h3>
            <ul className="mt-2 space-y-2">
              {parentEdges.length === 0 ? (
                <li className="text-sm text-[var(--foreground-muted)]">
                  Top of the tree.
                </li>
              ) : (
                parentEdges.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between rounded-md border bg-[var(--surface-muted)]/40 px-3 py-2 text-sm"
                  >
                    <Link
                      href={`/entities/${p.parentId}`}
                      className="font-medium hover:text-[var(--accent)]"
                    >
                      {p.parentName}
                    </Link>
                    <span className="tabular-nums text-[var(--foreground-muted)]">
                      {formatPct(p.ownershipPct)}% · {p.kind}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
              Owns
            </h3>
            <ul className="mt-2 space-y-2">
              {childEdges.length === 0 ? (
                <li className="text-sm text-[var(--foreground-muted)]">
                  No subsidiaries.
                </li>
              ) : (
                childEdges.map((c) => {
                  const remove = deleteRelationship.bind(null, c.id);
                  return (
                    <li
                      key={c.id}
                      className="flex items-center justify-between rounded-md border bg-[var(--surface-muted)]/40 px-3 py-2 text-sm"
                    >
                      <Link
                        href={`/entities/${c.childId}`}
                        className="font-medium hover:text-[var(--accent)]"
                      >
                        {c.childName}
                      </Link>
                      <span className="flex items-center gap-3 tabular-nums text-[var(--foreground-muted)]">
                        <span>
                          {formatPct(c.ownershipPct)}% · {c.kind}
                        </span>
                        <DeleteForm action={remove} />
                      </span>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </div>

        {siblings.length > 0 ? (
          <AddCard title="Add subsidiary">
            <form
              action={createRelationship}
              className="grid grid-cols-1 gap-4 sm:grid-cols-4"
            >
              <input type="hidden" name="parentId" value={entityId} />
              <Select
                label="Child entity"
                name="childId"
                required
                options={siblings.map((s) => ({ value: s.id, label: s.name }))}
                className="sm:col-span-2"
              />
              <Select
                label="Kind"
                name="kind"
                required
                options={relationshipKindOptions}
                defaultValue="subsidiary"
              />
              <Field
                label="Ownership %"
                name="ownershipPct"
                type="number"
                required
                defaultValue="100"
              />
              <div className="sm:col-span-4 flex justify-end">
                <button
                  type="submit"
                  className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
                >
                  Add relationship
                </button>
              </div>
            </form>
          </AddCard>
        ) : null}
      </Section>

      <Section title="Officers">
        {officerRows.length === 0 ? (
          <p className="text-sm text-[var(--foreground-muted)]">
            No officers on file.
          </p>
        ) : (
          <ul className="divide-y rounded-md border bg-[var(--surface-muted)]/40">
            {officerRows.map((o) => {
              const remove = deleteOfficer.bind(null, o.id, entityId);
              return (
                <li
                  key={o.id}
                  className="flex items-center justify-between px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-medium">{o.name}</div>
                    <div className="text-xs text-[var(--foreground-muted)]">
                      {o.title}
                      {o.email ? ` · ${o.email}` : ""}
                    </div>
                  </div>
                  <DeleteForm action={remove} />
                </li>
              );
            })}
          </ul>
        )}
        <AddCard title="Add officer">
          <form
            action={createOfficer}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            <input type="hidden" name="entityId" value={entityId} />
            <Field label="Name" name="name" required />
            <Field label="Title" name="title" required />
            <Field label="Email" name="email" type="email" />
            <Field label="Appointed" name="appointedAt" type="date" />
            <Field label="Term ends" name="termEndsAt" type="date" />
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Add officer
              </button>
            </div>
          </form>
        </AddCard>
      </Section>

      <Section title="Directors">
        {directorRows.length === 0 ? (
          <p className="text-sm text-[var(--foreground-muted)]">
            No directors on file.
          </p>
        ) : (
          <ul className="divide-y rounded-md border bg-[var(--surface-muted)]/40">
            {directorRows.map((d) => {
              const remove = deleteDirector.bind(null, d.id, entityId);
              return (
                <li
                  key={d.id}
                  className="flex items-center justify-between px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-medium">{d.name}</div>
                    <div className="text-xs text-[var(--foreground-muted)]">
                      {d.isChair ? "Chair" : "Director"}
                      {d.email ? ` · ${d.email}` : ""}
                      {d.notes ? ` · ${d.notes}` : ""}
                    </div>
                  </div>
                  <DeleteForm action={remove} />
                </li>
              );
            })}
          </ul>
        )}
        <AddCard title="Add director">
          <form
            action={createDirector}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            <input type="hidden" name="entityId" value={entityId} />
            <Field label="Name" name="name" required />
            <Field label="Email" name="email" type="email" />
            <Field label="Appointed" name="appointedAt" type="date" />
            <Field label="Term ends" name="termEndsAt" type="date" />
            <Checkbox
              label="Board chair"
              name="isChair"
              className="sm:col-span-2"
            />
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Add director
              </button>
            </div>
          </form>
        </AddCard>
      </Section>

      <Section title="Share ledger">
        {shareRows.length === 0 ? (
          <p className="text-sm text-[var(--foreground-muted)]">
            No issuances recorded.
          </p>
        ) : (
          <div className="overflow-hidden rounded-md border bg-[var(--surface-muted)]/40">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wider text-[var(--foreground-muted)]">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Holder</th>
                  <th className="px-4 py-2 text-left font-medium">Class</th>
                  <th className="px-4 py-2 text-right font-medium">Shares</th>
                  <th className="px-4 py-2 text-right font-medium">
                    % of total
                  </th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {shareRows.map((r) => {
                  const remove = deleteShareEntry.bind(null, r.id, entityId);
                  return (
                    <tr key={r.id} className="border-t">
                      <td className="px-4 py-2 font-medium">{r.holderName}</td>
                      <td className="px-4 py-2 text-[var(--foreground-muted)]">
                        {r.shareClass}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {Number(r.shares).toLocaleString()}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-[var(--foreground-muted)]">
                        {shareTotal > 0
                          ? ((Number(r.shares) / shareTotal) * 100).toFixed(1)
                          : "0.0"}
                        %
                      </td>
                      <td className="px-4 py-2 text-right">
                        <DeleteForm action={remove} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t bg-[var(--surface-muted)]/60 text-xs uppercase tracking-wider text-[var(--foreground-muted)]">
                  <td className="px-4 py-2 font-medium" colSpan={2}>
                    Total
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {shareTotal.toLocaleString()}
                  </td>
                  <td className="px-4 py-2" colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <AddCard title="Add share entry">
          <form
            action={createShareEntry}
            className="grid grid-cols-1 gap-4 sm:grid-cols-4"
          >
            <input type="hidden" name="entityId" value={entityId} />
            <Field
              label="Holder"
              name="holderName"
              required
              className="sm:col-span-2"
            />
            <Field
              label="Share class"
              name="shareClass"
              required
              defaultValue="Common"
            />
            <Field label="Shares" name="shares" type="number" required />
            <Field label="Issued" name="issuedAt" type="date" />
            <div className="sm:col-span-4 flex justify-end">
              <button
                type="submit"
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Record issuance
              </button>
            </div>
          </form>
        </AddCard>
      </Section>

      <Section title="Edit details">
        <form
          action={updateEntityBound}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <Field
            label="Legal name"
            name="name"
            required
            defaultValue={entity.name}
          />
          <Select
            label="Type"
            name="entityType"
            options={entityTypeOptions}
            defaultValue={entity.entityType}
            required
          />
          <Field
            label="Jurisdiction"
            name="jurisdiction"
            required
            defaultValue={entity.jurisdiction}
          />
          <Field
            label="Formed on"
            name="formedAt"
            type="date"
            defaultValue={entity.formedAt ?? ""}
          />
          <Select
            label="Status"
            name="status"
            options={statusOptions}
            defaultValue={entity.status}
          />
          <Field label="Notes" name="notes" defaultValue={entity.notes ?? ""} />
          <div className="sm:col-span-2 flex items-center justify-between">
            <form action={deleteEntityBound}>
              <button
                type="submit"
                className="rounded-md border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
              >
                Delete entity
              </button>
            </form>
            <button
              type="submit"
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              Save changes
            </button>
          </div>
        </form>
      </Section>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border bg-[var(--surface)] p-6 space-y-5">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
        {title}
      </h2>
      {children}
    </section>
  );
}

function AddCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <details className="rounded-md border bg-[var(--surface-muted)]/40">
      <summary className="cursor-pointer px-4 py-2 text-sm font-medium select-none">
        + {title}
      </summary>
      <div className="border-t px-4 py-4">{children}</div>
    </details>
  );
}

function DeleteForm({ action }: { action: () => Promise<void> }) {
  return (
    <form action={action}>
      <button
        type="submit"
        aria-label="Remove"
        className="rounded-md border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
      >
        Remove
      </button>
    </form>
  );
}

function formatPct(value: string): string {
  const n = Number(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}
