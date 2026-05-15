import { signOut } from "@/auth";

type Props = {
  email: string | null | undefined;
  tenantName: string | null;
};

async function signOutAction() {
  "use server";
  await signOut({ redirectTo: "/signin" });
}

export function Topbar({ email, tenantName }: Props) {
  const initial = (email?.[0] ?? "?").toUpperCase();

  return (
    <header className="flex items-center justify-between border-b bg-[var(--surface)] px-6 py-3">
      <div className="flex items-center gap-3 text-sm">
        <span className="text-[var(--foreground-muted)]">Tenant</span>
        <span className="rounded-md border bg-[var(--surface-muted)] px-2 py-1 font-medium">
          {tenantName ?? "No workspace yet"}
        </span>
      </div>

      <div className="flex items-center gap-3">
        {email ? (
          <span className="text-sm text-[var(--foreground-muted)] hidden sm:inline">
            {email}
          </span>
        ) : null}
        <span
          aria-hidden
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)]/15 text-[var(--accent)] text-sm font-semibold"
        >
          {initial}
        </span>
        <form action={signOutAction}>
          <button
            type="submit"
            className="rounded-md border px-3 py-1.5 text-sm hover:bg-[var(--surface-muted)]"
          >
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}
