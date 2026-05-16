import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { documents, entities } from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { Select } from "@/components/form-controls";
import { MarkdownView } from "@/components/markdown-view";
import { ANTHROPIC_MODEL, hasAnthropic } from "@/lib/ai/config";
import { requireTenant } from "@/lib/require-tenant";
import { answerQuestion } from "@/lib/vault/qa";
import { askVault, uploadDocument } from "./actions";

export const metadata = { title: "Vault" };

const documentKindLabel: Record<string, string> = {
  charter: "Charter",
  bylaws: "Bylaws",
  board_minutes: "Board minutes",
  stockholder_agreement: "Stockholder agreement",
  shareholder_agreement: "Shareholder agreement",
  operating_agreement: "Operating agreement",
  resolution: "Resolution",
  policy: "Policy",
  other: "Other",
};

export default async function VaultPage({
  searchParams,
}: {
  searchParams: { q?: string };
}) {
  const { tenant } = await requireTenant();
  const question = searchParams.q?.trim() ?? "";

  const [docs, entityRows, qa] = await withTenant(tenant.id, async (tx) => {
    const docs = await tx
      .select({
        id: documents.id,
        title: documents.title,
        filename: documents.filename,
        kind: documents.kind,
        pageCount: documents.pageCount,
        sizeBytes: documents.sizeBytes,
        createdAt: documents.createdAt,
        entityName: entities.name,
        entityId: entities.id,
      })
      .from(documents)
      .leftJoin(entities, eq(entities.id, documents.entityId))
      .orderBy(desc(documents.createdAt));

    const entityRows = await tx
      .select({ id: entities.id, name: entities.name })
      .from(entities)
      .orderBy(asc(entities.name));

    const qa = question
      ? await answerQuestion(tx, { question })
      : null;

    return [docs, entityRows, qa] as const;
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
          Vault
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Document vault & Q&amp;A
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-[var(--foreground-muted)]">
          Upload charters, bylaws, stockholder agreements, and board minutes.
          Quorum chunks them clause-aware, embeds into pgvector, and answers
          questions with citations linking back to the source paragraph.
        </p>
      </header>

      <section className="rounded-2xl border bg-[var(--surface)] p-6">
        <form action={askVault} className="space-y-3">
          <label className="block text-sm">
            <span className="font-medium">Ask the vault</span>
            <textarea
              name="question"
              defaultValue={question}
              rows={2}
              minLength={4}
              required
              placeholder="What does our charter say about the quorum required for board action?"
              className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
            />
          </label>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[var(--foreground-muted)]">
              Answering via{" "}
              <span className="font-medium">
                {hasAnthropic()
                  ? `Anthropic ${ANTHROPIC_MODEL}`
                  : "local mock"}
              </span>{" "}
              over {docs.length} document{docs.length === 1 ? "" : "s"}.
            </span>
            <button
              type="submit"
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              Ask
            </button>
          </div>
        </form>

        {qa ? (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[5fr,4fr]">
            <article className="rounded-xl border bg-[var(--surface-muted)]/30 p-5">
              <div className="flex items-center justify-between text-xs text-[var(--foreground-muted)]">
                <span className="font-medium uppercase tracking-wider">
                  Answer
                </span>
                <span className="font-mono">{qa.model}</span>
              </div>
              <div className="mt-3">
                <MarkdownView content={qa.answer} />
              </div>
            </article>
            <aside>
              <div className="text-xs font-medium uppercase tracking-wider text-[var(--foreground-muted)]">
                Citations
              </div>
              {qa.citations.length === 0 ? (
                <p className="mt-2 text-sm text-[var(--foreground-muted)]">
                  No relevant clauses in the vault.
                </p>
              ) : (
                <ol className="mt-3 space-y-3">
                  {qa.citations.map((c, i) => (
                    <li
                      key={c.chunkId}
                      className="rounded-md border bg-[var(--surface-muted)]/40 p-3 text-sm"
                    >
                      <div className="flex items-center justify-between">
                        <Link
                          href={`/vault/${c.documentId}#chunk-${c.chunkIndex}`}
                          className="font-medium hover:text-[var(--accent)]"
                        >
                          [{i + 1}] {c.documentTitle}
                        </Link>
                        <span className="text-xs tabular-nums text-[var(--foreground-muted)]">
                          cos {c.similarity.toFixed(3)}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-[var(--foreground-muted)]">
                        {documentKindLabel[c.documentKind] ?? c.documentKind}
                        {c.heading ? ` · ${c.heading}` : ""}
                        {c.pageNumber ? ` · page ${c.pageNumber}` : ""}
                      </div>
                      <p className="mt-2 text-xs text-[var(--foreground-muted)] line-clamp-4">
                        {c.content}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </aside>
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border bg-[var(--surface)] overflow-hidden">
        <header className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
            Documents
          </h2>
          <span className="text-xs text-[var(--foreground-muted)]">
            {docs.length} on file
          </span>
        </header>
        <table className="w-full text-sm">
          <thead className="bg-[var(--surface-muted)]/60 text-xs uppercase tracking-wider text-[var(--foreground-muted)]">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Title</th>
              <th className="text-left px-4 py-3 font-medium">Kind</th>
              <th className="text-left px-4 py-3 font-medium">Entity</th>
              <th className="text-right px-4 py-3 font-medium">Size</th>
              <th className="text-right px-4 py-3 font-medium">Pages</th>
              <th className="text-right px-4 py-3 font-medium">Uploaded</th>
            </tr>
          </thead>
          <tbody>
            {docs.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-sm text-[var(--foreground-muted)]"
                >
                  Empty vault. Upload a document below.
                </td>
              </tr>
            ) : (
              docs.map((d) => (
                <tr
                  key={d.id}
                  className="border-t hover:bg-[var(--surface-muted)]/40 transition"
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/vault/${d.id}`}
                      className="font-medium hover:text-[var(--accent)]"
                    >
                      {d.title}
                    </Link>
                    <div className="text-xs text-[var(--foreground-muted)] font-mono">
                      {d.filename}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[var(--foreground-muted)]">
                    {documentKindLabel[d.kind] ?? d.kind}
                  </td>
                  <td className="px-4 py-3 text-[var(--foreground-muted)]">
                    {d.entityName ? (
                      <Link
                        href={`/entities/${d.entityId}`}
                        className="hover:text-[var(--accent)]"
                      >
                        {d.entityName}
                      </Link>
                    ) : (
                      <span className="text-xs">Tenant-wide</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-[var(--foreground-muted)]">
                    {formatBytes(d.sizeBytes)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-[var(--foreground-muted)]">
                    {d.pageCount ?? ""}
                  </td>
                  <td className="px-4 py-3 text-right text-[var(--foreground-muted)] tabular-nums">
                    {d.createdAt.toISOString().slice(0, 10)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <details className="rounded-2xl border bg-[var(--surface)]">
        <summary className="cursor-pointer px-6 py-4 text-sm font-medium select-none">
          + Upload a document
        </summary>
        <form
          action={uploadDocument}
          className="grid grid-cols-1 gap-4 border-t px-6 py-5 sm:grid-cols-2"
          encType="multipart/form-data"
        >
          <label className="block text-sm sm:col-span-2">
            <span className="font-medium">Title</span>
            <input
              type="text"
              name="title"
              required
              placeholder="Amended and Restated Certificate of Incorporation"
              className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
            />
          </label>
          <Select
            label="Kind"
            name="kind"
            required
            options={Object.entries(documentKindLabel).map(([value, label]) => ({
              value,
              label,
            }))}
            defaultValue="charter"
          />
          <Select
            label="Entity (optional)"
            name="entityId"
            options={[{ value: "", label: "Tenant-wide" }].concat(
              entityRows.map((e) => ({ value: e.id, label: e.name })),
            )}
            defaultValue=""
          />
          <label className="block text-sm sm:col-span-2">
            <span className="font-medium">File</span>
            <input
              type="file"
              name="file"
              required
              accept=".pdf,.md,.txt,.html,application/pdf,text/plain,text/markdown,text/html"
              className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-sm outline-none file:mr-3 file:rounded file:border-0 file:bg-[var(--surface-muted)] file:px-3 file:py-1 file:text-xs"
            />
            <span className="mt-1 block text-xs text-[var(--foreground-muted)]">
              PDF, Markdown, plain text, or HTML. Up to 20 MB. Files are stored
              locally under <code>.uploads/</code> (gitignored).
            </span>
          </label>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              Upload & index
            </button>
          </div>
        </form>
      </details>
    </div>
  );
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
