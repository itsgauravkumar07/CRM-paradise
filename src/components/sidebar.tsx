"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cx } from "@/components/ui";

export type NavItem = { href: string; label: string; soon?: boolean };
export type NavGroup = { title?: string; items: NavItem[] };

export function Sidebar({
  groups,
  user,
  logoutAction,
}: {
  groups: NavGroup[];
  user: { name: string; role: string };
  logoutAction: () => Promise<void>;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

  const nav = (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {groups.map((g, i) => (
        <div key={i}>
          {g.title && <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{g.title}</p>}
          <ul className="space-y-0.5">
            {g.items.map((it) => (
              <li key={it.href}>
                <Link
                  href={it.href}
                  onClick={() => setOpen(false)}
                  className={cx(
                    "flex items-center justify-between rounded-md px-2 py-1.5",
                    isActive(it.href) ? "bg-brand-soft font-medium text-brand" : "text-foreground/80 hover:bg-background",
                  )}
                >
                  {it.label}
                  {it.soon && <span className="text-[10px] text-muted">soon</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );

  const footer = (
    <div className="border-t border-border p-3">
      <p className="truncate px-2 font-medium">{user.name}</p>
      <p className="truncate px-2 text-xs text-muted">{user.role}</p>
      <div className="mt-2 flex gap-1">
        <Link href="/change-password" className="rounded-md px-2 py-1 text-xs text-muted hover:bg-background hover:text-foreground">
          Change password
        </Link>
        <form action={logoutAction}>
          <button className="rounded-md px-2 py-1 text-xs text-muted hover:bg-background hover:text-foreground">Sign out</button>
        </form>
      </div>
    </div>
  );

  const brand = (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="flex size-8 items-center justify-center rounded-lg bg-brand text-xs font-bold text-white">PY</span>
      <span className="font-semibold">Paradise Yatra</span>
    </Link>
  );

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-surface px-4 lg:hidden">
        {brand}
        <button
          onClick={() => setOpen((o) => !o)}
          className="rounded-md border border-border px-3 py-1.5"
          aria-expanded={open}
          aria-label="Menu"
        >
          {open ? "Close" : "Menu"}
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 top-14 z-20 flex flex-col bg-surface lg:hidden">
          {nav}
          {footer}
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-surface lg:flex">
        <div className="flex h-14 items-center border-b border-border px-5">{brand}</div>
        {nav}
        {footer}
      </aside>
    </>
  );
}
