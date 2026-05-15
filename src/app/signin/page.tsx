import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";

export const metadata = { title: "Sign in to Quorum" };

async function signInAction(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return;
  await signIn("nodemailer", { email, redirectTo: "/" });
}

export default async function SignInPage() {
  const session = await auth();
  if (session?.user) redirect("/");

  return (
    <main className="min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-md rounded-2xl border bg-[var(--surface)] p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <span
            aria-hidden
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)] text-white text-base font-semibold"
          >
            Q
          </span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Quorum</h1>
            <p className="text-sm text-[var(--foreground-muted)]">
              Corporate governance, sized for in-house counsel.
            </p>
          </div>
        </div>

        <form action={signInAction} className="space-y-4">
          <label className="block">
            <span className="text-sm font-medium">Work email</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
              placeholder="counsel@acme.com"
            />
          </label>
          <button
            type="submit"
            className="w-full rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--accent-hover)]"
          >
            Send sign-in link
          </button>
        </form>

        <p className="mt-6 text-xs text-[var(--foreground-muted)]">
          Local dev: the magic link is printed to the server terminal instead of
          being emailed. Open the link in the same browser to complete sign-in.
        </p>
      </div>
    </main>
  );
}
