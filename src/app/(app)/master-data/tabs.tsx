"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

const TABS = [
  { href: "/master-data", label: "Overview" },
  { href: "/master-data/destinations", label: "Destinations" },
  { href: "/master-data/hotels", label: "Hotels" },
  { href: "/master-data/cabs", label: "Cabs" },
  { href: "/master-data/activities", label: "Activities" },
  { href: "/master-data/day-plans", label: "Day plans" },
  { href: "/master-data/addons", label: "Add-ons & visa" },
  { href: "/master-data/import", label: "Import / export" },
] as { href: string; label: string; soon?: boolean }[];

export function MasterTabs() {
  const path = usePathname();
  return (
    <nav className="-mx-4 mb-6 overflow-x-auto border-b border-border px-4 sm:mx-0 sm:px-0" aria-label="Master data sections">
      <ul className="flex min-w-max gap-1">
        {TABS.map((t) => {
          const active = t.href === "/master-data" ? path === t.href : path.startsWith(t.href);
          return (
            <li key={t.href}>
              {t.soon ? (
                <span className="inline-block px-3 py-2.5 text-muted/70" title="Coming in step 2b">
                  {t.label} <span className="text-[10px]">soon</span>
                </span>
              ) : (
                <Link
                  href={t.href}
                  className={cx(
                    "inline-block border-b-2 px-3 py-2.5",
                    active ? "border-brand font-medium text-brand" : "border-transparent text-muted hover:text-foreground",
                  )}
                >
                  {t.label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
