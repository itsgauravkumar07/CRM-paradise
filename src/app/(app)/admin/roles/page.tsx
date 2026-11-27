import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { can, MODULES, PRICING_VISIBILITY, type Permissions } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { Role } from "@/models/Role";
import { User } from "@/models/User";
import { Badge, PageHeader, Table, buttonClass } from "@/components/ui";

export const metadata = { title: "Roles" };

export default async function RolesPage() {
  const me = await requirePermission("users");
  await dbConnect();
  const [roles, counts] = await Promise.all([
    Role.find().sort({ isSystem: -1, name: 1 }).lean(),
    User.aggregate<{ _id: unknown; n: number }>([{ $match: { status: "active" } }, { $group: { _id: "$roleId", n: { $sum: 1 } } }]),
  ]);
  const count = new Map(counts.map((c) => [String(c._id), c.n]));

  return (
    <>
      <PageHeader
        title="Roles"
        subtitle="A role is a set of permissions per module. Every user has one role."
        actions={can(me.role.permissions, "users", "create") && <Link href="/admin/roles/new" className={buttonClass()}>New role</Link>}
      />
      <Table>
        <thead>
          <tr><th>Role</th><th className="hidden md:table-cell">Modules</th><th>Pricing visibility</th><th>Active users</th></tr>
        </thead>
        <tbody>
          {roles.map((r) => {
            const perms = (r.permissions ?? {}) as Permissions;
            const mods = MODULES.filter((m) => perms[m.key]?.length).length;
            return (
              <tr key={String(r._id)} className="hover:bg-background/60">
                <td>
                  <Link href={`/admin/roles/${r._id}`} className="font-medium text-brand hover:underline">{r.name}</Link>
                  {r.isSystem && <span className="ml-2"><Badge tone="teal">System</Badge></span>}
                  {r.description && <p className="text-xs text-muted">{r.description}</p>}
                </td>
                <td className="hidden text-muted md:table-cell">{mods} of {MODULES.length}</td>
                <td>{PRICING_VISIBILITY.find((p) => p.key === r.flags?.pricingVisibility)?.label ?? "—"}</td>
                <td>{count.get(String(r._id)) ?? 0}</td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </>
  );
}
