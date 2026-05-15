export const metadata = { title: "Check your terminal" };

export default function CheckEmailPage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-md rounded-2xl border bg-[var(--surface)] p-8 shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight">
          Check the dev terminal
        </h1>
        <p className="mt-3 text-sm text-[var(--foreground-muted)]">
          A sign-in link was generated. In local development the link is
          printed to the server terminal instead of being emailed. Paste it
          into this browser to finish signing in.
        </p>
        <p className="mt-6 text-xs text-[var(--foreground-muted)]">
          Production wiring (SMTP, Resend, etc.) lands when the app is
          deployed.
        </p>
      </div>
    </main>
  );
}
