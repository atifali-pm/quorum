import type { ReactNode } from "react";

type Props = {
  kicker: string;
  title: string;
  description: string;
  bullets: string[];
  badge?: ReactNode;
};

export function PhasePlaceholder({
  kicker,
  title,
  description,
  bullets,
  badge,
}: Props) {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="rounded-2xl border bg-[var(--surface)] p-8">
        <div className="flex items-center gap-2">
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
            {kicker}
          </p>
          {badge}
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-3 text-sm text-[var(--foreground-muted)]">
          {description}
        </p>
        <ul className="mt-6 space-y-2">
          {bullets.map((b) => (
            <li
              key={b}
              className="flex items-start gap-3 text-sm text-[var(--foreground-muted)]"
            >
              <span
                aria-hidden
                className="mt-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
              />
              {b}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
