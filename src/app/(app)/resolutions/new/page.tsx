import Link from "next/link";
import { asc, eq, isNull, or } from "drizzle-orm";
import { entities, resolutionTemplates } from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { Select } from "@/components/form-controls";
import { requireTenant } from "@/lib/require-tenant";
import { createResolutionDraft } from "../actions";
import { ANTHROPIC_MODEL, hasAnthropic } from "@/lib/ai/config";

export const metadata = { title: "New resolution" };

export default async function NewResolutionPage({
  searchParams,
}: {
  searchParams: { entity?: string; template?: string };
}) {
  const { tenant } = await requireTenant();

  const [entityRows, templateRows] = await withTenant(tenant.id, async (tx) => {
    const eRows = await tx
      .select({ id: entities.id, name: entities.name })
      .from(entities)
      .orderBy(asc(entities.name));

    const tRows = await tx
      .select({
        id: resolutionTemplates.id,
        kind: resolutionTemplates.kind,
        name: resolutionTemplates.name,
        description: resolutionTemplates.description,
        body: resolutionTemplates.body,
      })
      .from(resolutionTemplates)
      .where(
        or(
          isNull(resolutionTemplates.tenantId),
          eq(resolutionTemplates.tenantId, tenant.id),
        ),
      )
      .orderBy(asc(resolutionTemplates.kind), asc(resolutionTemplates.name));

    return [eRows, tRows] as const;
  });

  const selectedTemplateId = searchParams.template ?? templateRows[0]?.id ?? "";
  const selectedEntityId = searchParams.entity ?? entityRows[0]?.id ?? "";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/resolutions"
            className="text-[var(--foreground-muted)] hover:text-[var(--accent)]"
          >
            Resolutions
          </Link>
          <span className="text-[var(--foreground-muted)]">/</span>
          <span className="text-[var(--foreground-muted)]">New</span>
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Draft a resolution
        </h1>
        <p className="mt-1 text-sm text-[var(--foreground-muted)]">
          Pick a template, choose the entity, describe what you want resolved.
          Quorum pulls in entity context, retrieves relevant clauses from
          prior resolutions in the vault, then drafts via{" "}
          <span className="font-medium">
            {hasAnthropic() ? ANTHROPIC_MODEL : "the local mock drafter"}
          </span>
          .
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr,3fr]">
        <div className="space-y-3">
          <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
            Templates
          </h2>
          {templateRows.length === 0 ? (
            <p className="text-sm text-[var(--foreground-muted)]">
              No templates available yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {templateRows.map((t) => (
                <li
                  key={t.id}
                  className={`rounded-2xl border p-4 transition ${
                    t.id === selectedTemplateId
                      ? "border-[var(--accent)] bg-[var(--accent)]/5"
                      : "bg-[var(--surface)] hover:bg-[var(--surface-muted)]/40"
                  }`}
                >
                  <Link
                    href={`/resolutions/new?template=${t.id}${selectedEntityId ? `&entity=${selectedEntityId}` : ""}`}
                    className="block"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
                        {t.kind.replace(/_/g, " ")}
                      </span>
                      {t.id === selectedTemplateId ? (
                        <span className="rounded-full border border-[var(--accent)]/30 bg-white px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[var(--accent)]">
                          Selected
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-1 text-sm font-semibold">{t.name}</h3>
                    {t.description ? (
                      <p className="mt-1 text-xs text-[var(--foreground-muted)]">
                        {t.description}
                      </p>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-6">
          <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
            What needs resolving?
          </h2>
          <form action={createResolutionDraft} className="mt-3 space-y-4">
            <input type="hidden" name="templateId" value={selectedTemplateId} />
            <Select
              label="Entity"
              name="entityId"
              required
              defaultValue={selectedEntityId}
              options={entityRows.map((e) => ({
                value: e.id,
                label: e.name,
              }))}
            />

            <label className="block text-sm">
              <span className="font-medium">Prompt</span>
              <textarea
                name="prompt"
                rows={8}
                required
                minLength={8}
                placeholder="Authorise a $5M unsecured revolving line of credit with First Union Bank, with our CFO authorised to sign the loan agreement and any related security documents."
                className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
              />
              <span className="mt-1 block text-xs text-[var(--foreground-muted)]">
                Plain English. The drafter is given the entity, its officers
                and directors, and the most similar clauses from prior
                resolutions.
              </span>
            </label>

            <div className="flex items-center justify-between rounded-md border bg-[var(--surface-muted)]/40 px-3 py-2 text-xs text-[var(--foreground-muted)]">
              <span>
                Drafting via{" "}
                <span className="font-medium">
                  {hasAnthropic()
                    ? `Anthropic ${ANTHROPIC_MODEL}`
                    : "local mock drafter"}
                </span>
              </span>
              <span>
                {hasAnthropic()
                  ? "Real API call · cached system prompt"
                  : "Set ANTHROPIC_API_KEY to use Claude"}
              </span>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Generate draft
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
