"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  FileText,
  LayoutDashboard,
  Library,
  type LucideIcon,
  Network,
  Settings,
} from "lucide-react";

type Item = { href: string; label: string; icon: LucideIcon };

const items: Item[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/entities", label: "Entities", icon: Network },
  { href: "/resolutions", label: "Resolutions", icon: FileText },
  { href: "/vault", label: "Vault", icon: Library },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden md:flex md:w-64 md:flex-col border-r bg-[var(--surface)]">
      <div className="flex items-center gap-3 px-6 py-5 border-b">
        <span
          aria-hidden
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-white text-base font-semibold"
        >
          Q
        </span>
        <div>
          <div className="text-sm font-semibold tracking-tight">Quorum</div>
          <div className="text-xs text-[var(--foreground-muted)]">
            Governance, structured.
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4">
        <ul className="space-y-1">
          {items.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/"
                ? pathname === "/"
                : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={[
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition",
                    active
                      ? "bg-[var(--accent)]/10 text-[var(--accent)] font-medium"
                      : "text-[var(--foreground-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]",
                  ].join(" ")}
                >
                  <Icon
                    className="h-4 w-4"
                    aria-hidden
                    strokeWidth={active ? 2.25 : 2}
                  />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="px-6 py-4 border-t text-xs text-[var(--foreground-muted)]">
        Phase 3 live. Realtime collab editor lands next.
      </div>
    </aside>
  );
}
