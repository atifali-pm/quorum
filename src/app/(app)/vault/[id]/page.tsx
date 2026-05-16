import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import {
  documentChunks,
  documents,
  entities,
} from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { MarkdownView } from "@/components/markdown-view";
import { ANTHROPIC_MODEL, hasAnthropic } from "@/lib/ai/config";
import { requireTenant } from "@/lib/require-tenant";
import { answerQuestion } from "@/lib/vault/qa";
import { askVault, deleteDocument } from "../actions";

export const metadata = { title: "Document" };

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

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { q?: string };
}) {
  const { tenant } = await requireTenant();
  const id = params.id;
  const question = searchParams.q?.trim() ?? "";

  const data = await withTenant(tenant.id, async (tx) => {
    const [row] = await tx
      .select({
        doc: documents,
        entityName: entities.name,
        entityId: entities.id,
      })
      .from(documents)
      .leftJoin(entities, eq(entities.id, documents.entityId))
      .where(eq(documents.id, id))
      .limit(1);
    if (!row) return null;

    const chunks = await tx
      .select()
      .from(documentChunks)
      .where(eq(documentChunks.documentId, id))
      .orderBy(asc(documentChunks.chunkIndex));

    const qa = question
      ? await answerQuestion(tx, {
          question,
          documentId: id,
          entityName: row.entityName ?? null,
        })
      : null;

    return { ...row, chunks, qa };
  });

  if (!data) notFound();

  const { doc, entityName, entityId, chunks, qa } = data;
  const deleteBound = deleteDocument.bind(null, doc.id);

  // Cited chunk index → citation number for highlight.
  const citedByIndex = new Map<number, number>();
  qa?.citations.forEach((c, i) => {
    citedByIndex.set(c.chunkIndex, i + 1);
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs">
            <Link
              href="/vault"
              className="text-[var(--foreground-muted)] hover:text-[var(--accent)]"
            >
              Vault
            </Link>
            <span className="text-[var(--foreground-muted)]">/</span>
            <span className="text-[var(--foreground-muted)]">{doc.title}</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {doc.title}
          </h1>
          <p className="mt-1 text-sm text-[var(--foreground-muted)]">
            {documentKindLabel[doc.kind] ?? doc.kind}
            {entityName ? (
              <>
                {" "}
                ·{" "}
                <Link
                  href={`/entities/${entityId}`}
                  className="hover:text-[var(--accent)]"
                >
                  {entityName}
                </Link>
              </>
            ) : null}
            {doc.pageCount ? ` · ${doc.pageCount} pages` : ""} ·{" "}
            <span className="font-mono text-xs">{doc.filename}</span>
          </p>
        </div>
        <form action={deleteBound}>
          <button
            type="submit"
            className="rounded-md border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
          >
            Remove from vault
          </button>
        </form>
      </header>

      <section className="rounded-2xl border bg-[var(--surface)] p-6">
        <form action={askVault} className="space-y-3">
          <input type="hidden" name="documentId" value={doc.id} />
          <label className="block text-sm">
            <span className="font-medium">Ask this document</span>
            <textarea
              name="question"
              defaultValue={question}
              rows={2}
              minLength={4}
              required
              placeholder="What is the quorum required for a meeting of the Board of Directors?"
              className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
            />
          </label>
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--foreground-muted)]">
              Scoped to this document · answering via{" "}
              <span className="font-medium">
                {hasAnthropic() ? `Anthropic ${ANTHROPIC_MODEL}` : "local mock"}
              </span>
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
                  No clauses in this document matched.
                </p>
              ) : (
                <ol className="mt-3 space-y-3">
                  {qa.citations.map((c, i) => (
                    <li
                      key={c.chunkId}
                      className="rounded-md border bg-[var(--surface-muted)]/40 p-3 text-sm"
                    >
                      <div className="flex items-center justify-between">
                        <a
                          href={`#chunk-${c.chunkIndex}`}
                          className="font-medium hover:text-[var(--accent)]"
                        >
                          [{i + 1}]{" "}
                          {c.heading
                            ? c.heading
                            : `Clause ${c.chunkIndex + 1}`}
                        </a>
                        <span className="text-xs tabular-nums text-[var(--foreground-muted)]">
                          cos {c.similarity.toFixed(3)}
                        </span>
                      </div>
                      {c.pageNumber ? (
                        <div className="mt-0.5 text-xs text-[var(--foreground-muted)]">
                          page {c.pageNumber}
                        </div>
                      ) : null}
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

      <section className="rounded-2xl border bg-[var(--surface)]">
        <header className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
            Document
          </h2>
          <span className="text-xs text-[var(--foreground-muted)]">
            {chunks.length} clauses indexed
          </span>
        </header>
        <ol className="divide-y">
          {chunks.length === 0 ? (
            <li className="px-6 py-8 text-sm text-[var(--foreground-muted)]">
              No extracted content.
            </li>
          ) : (
            chunks.map((c) => {
              const citationNum = citedByIndex.get(c.chunkIndex);
              return (
                <li
                  key={c.id}
                  id={`chunk-${c.chunkIndex}`}
                  className={`scroll-mt-24 px-6 py-4 ${citationNum ? "bg-amber-50" : ""}`}
                >
                  <div className="flex items-center gap-2 text-xs text-[var(--foreground-muted)]">
                    <span className="font-mono">
                      §{c.chunkIndex + 1}
                    </span>
                    {c.pageNumber ? <span>· page {c.pageNumber}</span> : null}
                    {c.heading ? (
                      <span className="font-medium text-[var(--foreground)]">
                        · {c.heading}
                      </span>
                    ) : null}
                    {citationNum ? (
                      <span className="ml-auto rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-800">
                        Cited [{citationNum}]
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                    {c.content}
                  </p>
                </li>
              );
            })
          )}
        </ol>
      </section>
    </div>
  );
}
