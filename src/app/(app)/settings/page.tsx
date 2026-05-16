import { auth } from "@/auth";
import { getCurrentTenant } from "@/lib/current-tenant";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await auth();
  const tenant = session?.user?.id
    ? await getCurrentTenant(session.user.id)
    : null;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="rounded-2xl border bg-[var(--surface)] p-8">
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
          Settings
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Workspace
        </h1>
        <p className="mt-3 text-sm text-[var(--foreground-muted)]">
          Tenant-scoped settings live here. Phase 0 ships the multi-tenant
          model and Postgres row-level security; the management surface fills
          in alongside the entity graph.
        </p>

        <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Tenant" value={tenant?.name ?? "Not set"} />
          <Field label="Slug" value={tenant?.slug ?? "Not set"} mono />
          <Field label="Your role" value={tenant?.role ?? "Not set"} />
          <Field
            label="Signed in as"
            value={session?.user?.email ?? "Not signed in"}
          />
        </dl>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-lg border bg-[var(--surface-muted)]/40 p-4">
      <dt className="text-xs uppercase tracking-wider text-[var(--foreground-muted)]">
        {label}
      </dt>
      <dd
        className={`mt-1 text-sm font-medium ${mono ? "font-mono" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}
