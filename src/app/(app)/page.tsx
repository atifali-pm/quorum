import { count } from "drizzle-orm";
import { auth } from "@/auth";
import { documents, entities, resolutions } from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { getCurrentTenant } from "@/lib/current-tenant";

export const metadata = { title: "Overview" };

const phases = [
  {
    id: 0,
    title: "Phase 0. Scaffold",
    body: "App shell, multi-tenant model with Postgres row-level security, magic-link auth, base UI.",
    status: "shipped" as const,
  },
  {
    id: 1,
    title: "Phase 1. Entity graph",
    body: "Parent and subsidiary tree, jurisdictions, officers, directors, share ledger. Visualised on a graph rather than buried in a spreadsheet.",
    status: "shipped" as const,
  },
  {
    id: 2,
    title: "Phase 2. AI resolution drafting",
    body: "Board and shareholder resolutions drafted from a prompt with template library and clause-level retrieval over prior resolutions.",
    status: "shipped" as const,
  },
  {
    id: 3,
    title: "Phase 3. Document vault with RAG Q&A",
    body: "Charters, bylaws, board minutes uploaded, chunked, embedded. Q&A answers return with citations linking back to the source paragraph.",
    status: "shipped" as const,
  },
  {
    id: 4,
    title: "Phase 4. Realtime collaborative editor",
    body: "Yjs document per resolution draft. Multi-cursor, presence, inline comments. Multiple counsel can redline live.",
    status: "next" as const,
  },
  {
    id: 5,
    title: "Phase 5. Filing-prep agent",
    body: "LangGraph agent compiles a filing packet from entity state and uploaded docs, then pauses at an approval gate before anything goes out.",
    status: "planned" as const,
  },
];

const statusStyles: Record<(typeof phases)[number]["status"], string> = {
  shipped: "bg-[var(--accent)]/15 text-[var(--accent)] border-[var(--accent)]/20",
  next: "bg-amber-100 text-amber-800 border-amber-200",
  planned: "bg-slate-100 text-slate-600 border-slate-200",
};

export default async function OverviewPage() {
  const session = await auth();
  const tenant = session?.user?.id
    ? await getCurrentTenant(session.user.id)
    : null;

  let entityCount = 0;
  let resolutionCount = 0;
  let documentCount = 0;
  if (tenant) {
    const [counts] = await withTenant(tenant.id, async (tx) => {
      const [e] = await tx.select({ n: count() }).from(entities);
      const [r] = await tx.select({ n: count() }).from(resolutions);
      const [d] = await tx.select({ n: count() }).from(documents);
      return [
        {
          entities: e?.n ?? 0,
          resolutions: r?.n ?? 0,
          documents: d?.n ?? 0,
        },
      ] as const;
    });
    entityCount = counts.entities;
    resolutionCount = counts.resolutions;
    documentCount = counts.documents;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
          Overview
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Welcome to{" "}
          <span className="text-[var(--accent)]">
            {tenant?.name ?? "your workspace"}
          </span>
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-[var(--foreground-muted)]">
          Quorum treats corporate governance as structured data. Entities live
          in a graph the team can see, resolutions are drafted by an AI that
          has read the prior ones, and filings are compiled by an agent that
          pauses for your approval. The scaffold is live; the rest is the
          phase plan below.
        </p>
      </header>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Stat label="Entities" value={String(entityCount)} hint="Phase 1" />
        <Stat
          label="Resolutions"
          value={String(resolutionCount)}
          hint="Phase 2"
        />
        <Stat label="Documents" value={String(documentCount)} hint="Phase 3" />
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
          Roadmap
        </h2>
        <ol className="mt-3 space-y-3">
          {phases.map((p) => (
            <li
              key={p.id}
              className="flex items-start gap-4 rounded-xl border bg-[var(--surface)] p-4"
            >
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-[var(--surface-muted)] text-xs font-semibold">
                {p.id}
              </span>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold">{p.title}</h3>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${statusStyles[p.status]}`}
                  >
                    {p.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[var(--foreground-muted)]">
                  {p.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-xl border bg-[var(--surface)] p-4">
      <div className="text-xs uppercase tracking-wider text-[var(--foreground-muted)]">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      <div className="mt-1 text-xs text-[var(--foreground-muted)]">{hint}</div>
    </div>
  );
}
