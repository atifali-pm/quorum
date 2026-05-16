import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import {
  entities,
  resolutionTemplates,
  resolutions,
} from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { MarkdownView } from "@/components/markdown-view";
import { Field, Select } from "@/components/form-controls";
import { retrieveClauses } from "@/lib/ai/retrieval";
import { requireTenant } from "@/lib/require-tenant";
import { deleteResolution, updateResolution } from "../actions";

export const metadata = { title: "Resolution" };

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

export default async function ResolutionPage({
  params,
}: {
  params: { id: string };
}) {
  const { tenant } = await requireTenant();
  const id = params.id;

  const data = await withTenant(tenant.id, async (tx) => {
    const [row] = await tx
      .select({
        resolution: resolutions,
        entityName: entities.name,
        entityId: entities.id,
        templateName: resolutionTemplates.name,
        templateBody: resolutionTemplates.body,
        templateSystemPrompt: resolutionTemplates.systemPrompt,
        templateKind: resolutionTemplates.kind,
      })
      .from(resolutions)
      .innerJoin(entities, eq(entities.id, resolutions.entityId))
      .leftJoin(
        resolutionTemplates,
        eq(resolutionTemplates.id, resolutions.templateId),
      )
      .where(eq(resolutions.id, id))
      .limit(1);
    if (!row) return null;

    // Re-run retrieval so the viewer shows the clauses that informed the
    // draft. Exclude this resolution's own chunks.
    const retrieved = row.resolution.prompt
      ? await retrieveClauses(tx, row.resolution.prompt, {
          limit: 4,
          excludeResolutionId: id,
        })
      : [];

    return { ...row, retrieved };
  });

  if (!data) notFound();

  const { resolution, entityName, entityId, templateName, templateBody, retrieved } =
    data;
  const updateBound = updateResolution.bind(null, resolution.id);
  const deleteBound = deleteResolution.bind(null, resolution.id);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs">
            <Link
              href="/resolutions"
              className="text-[var(--foreground-muted)] hover:text-[var(--accent)]"
            >
              Resolutions
            </Link>
            <span className="text-[var(--foreground-muted)]">/</span>
            <span className="text-[var(--foreground-muted)]">
              {resolution.title}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {resolution.title}
          </h1>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            {kindLabel[resolution.kind] ?? resolution.kind} ·{" "}
            <Link
              href={`/entities/${entityId}`}
              className="hover:text-[var(--accent)]"
            >
              {entityName}
            </Link>{" "}
            · drafted {resolution.createdAt.toISOString().slice(0, 10)}
            {resolution.modelUsed ? (
              <>
                {" "}
                via{" "}
                <span className="font-mono text-xs">{resolution.modelUsed}</span>
              </>
            ) : null}
          </p>
        </div>
        <span
          className={`mt-1 inline-flex shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider ${statusStyles[resolution.status] ?? statusStyles.draft}`}
        >
          {resolution.status.replace(/_/g, " ")}
        </span>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[5fr,7fr]">
        <aside className="space-y-6">
          <section className="rounded-2xl border bg-[var(--surface)] p-6">
            <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
              Template
            </h2>
            <h3 className="mt-1 text-base font-semibold">
              {templateName ?? "Ad-hoc draft"}
            </h3>
            {templateBody ? (
              <div className="mt-3 border-t pt-3">
                <MarkdownView content={templateBody} />
              </div>
            ) : (
              <p className="mt-3 text-sm text-[var(--foreground-muted)]">
                The template was deleted or this draft did not use one.
              </p>
            )}
          </section>

          {resolution.prompt ? (
            <section className="rounded-2xl border bg-[var(--surface)] p-6">
              <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
                Prompt
              </h2>
              <p className="mt-2 text-sm leading-relaxed">{resolution.prompt}</p>
            </section>
          ) : null}

          {retrieved.length > 0 ? (
            <section className="rounded-2xl border bg-[var(--surface)] p-6">
              <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
                Retrieved clauses
              </h2>
              <p className="mt-1 text-xs text-[var(--foreground-muted)]">
                Cosine-similar clauses from the resolution vault.
              </p>
              <ol className="mt-3 space-y-3">
                {retrieved.map((c, i) => (
                  <li key={`${c.resolutionId}-${i}`} className="text-sm">
                    <div className="flex items-center justify-between">
                      <Link
                        href={`/resolutions/${c.resolutionId}`}
                        className="font-medium hover:text-[var(--accent)]"
                      >
                        [{i + 1}] {c.resolutionTitle}
                      </Link>
                      <span className="text-xs tabular-nums text-[var(--foreground-muted)]">
                        cos {c.similarity.toFixed(3)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--foreground-muted)] line-clamp-4">
                      {c.snippet}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </aside>

        <section className="rounded-2xl border bg-[var(--surface)] p-6">
          <div className="flex items-center justify-between border-b pb-3">
            <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
              Draft
            </h2>
            <span className="text-xs text-[var(--foreground-muted)]">
              {wordCount(resolution.body)} words
            </span>
          </div>
          <div className="mt-4">
            <MarkdownView content={resolution.body} />
          </div>
        </section>
      </div>

      <section className="rounded-2xl border bg-[var(--surface)] p-6">
        <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
          Edit & status
        </h2>
        <form action={updateBound} className="mt-3 space-y-4">
          <Field
            label="Title"
            name="title"
            required
            defaultValue={resolution.title}
          />
          <label className="block text-sm">
            <span className="font-medium">Body (Markdown)</span>
            <textarea
              name="body"
              rows={14}
              required
              defaultValue={resolution.body}
              className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-xs font-mono shadow-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
            />
          </label>
          <div className="flex items-center justify-between gap-4">
            <Select
              label="Status"
              name="status"
              defaultValue={resolution.status}
              options={[
                { value: "draft", label: "Draft" },
                { value: "under_review", label: "Under review" },
                { value: "finalized", label: "Finalized" },
                { value: "filed", label: "Filed" },
              ]}
            />
            <div className="flex items-center gap-2 self-end">
              <form action={deleteBound}>
                <button
                  type="submit"
                  className="rounded-md border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
                >
                  Delete
                </button>
              </form>
              <button
                type="submit"
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Save changes
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}

function wordCount(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}
