import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Sidebar, type NavGroup } from "@/components/sidebar";
import { logout } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  if (user.mustChangePassword) redirect("/change-password");
  const p = user.role.permissions;

  const groups: NavGroup[] = [
    {
      items: [
        { href: "/", label: "Dashboard" },
        ...(can(p, "itineraries") ? [{ href: "/itineraries", label: "Itineraries" }] : []),
        ...(can(p, "operations") ? [{ href: "/operations", label: "Operations" }] : []),
        ...(can(p, "packages") ? [{ href: "/packages", label: "Packages" }] : []),
        ...(can(p, "masterData") ? [{ href: "/master-data", label: "Master data" }] : []),
      ],
    },
    {
      title: "Admin",
      items: [
        ...(can(p, "users") ? [{ href: "/admin/users", label: "Users" }, { href: "/admin/roles", label: "Roles" }] : []),
        ...(can(p, "activityLog") ? [{ href: "/admin/activity", label: "Activity log" }] : []),
        ...(can(p, "settings") ? [{ href: "/settings", label: "Settings" }] : []),
      ],
    },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="lg:flex">
      <Sidebar groups={groups} user={{ name: user.name, role: user.role.name }} logoutAction={logout} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
