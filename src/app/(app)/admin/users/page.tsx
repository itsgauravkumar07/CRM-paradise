import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { User } from "@/models/User";
import { Role } from "@/models/Role";
import { escapeRegex, fmtDateTime, str } from "@/lib/format";
import { FilterSelect } from "@/components/filter-select";
import { Badge, Button, EmptyState, Input, PageHeader, Table, buttonClass } from "@/components/ui";

export const metadata = { title: "Users" };

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const me = await requirePermission("users");
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const role = str(sp.role);
  const status = str(sp.status);

  await dbConnect();
  const roles = await Role.find().sort({ name: 1 }).lean();
  const filter: Record<string, unknown> = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  if (role && roles.some((r) => String(r._id) === role)) filter.roleId = role;
  if (status === "active" || status === "inactive") filter.status = status;
  const users = await User.find(filter).sort({ status: 1, name: 1 }).limit(500).lean();
  const roleName = new Map(roles.map((r) => [String(r._id), r.name]));

  return (
    <>
      <PageHeader
        title="Users"
        subtitle={`${users.length} user${users.length === 1 ? "" : "s"}`}
        actions={can(me.role.permissions, "users", "create") && <Link href="/admin/users/new" className={buttonClass()}>Add user</Link>}
      />

      <form key={[q, role, status].join("|")} className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Search name, email or phone" className="w-full sm:w-72" />
        <FilterSelect name="role" defaultValue={role} className="w-auto">
          <option value="">All roles</option>
          {roles.map((r) => <option key={String(r._id)} value={String(r._id)}>{r.name}</option>)}
        </FilterSelect>
        <FilterSelect name="status" defaultValue={status} className="w-auto">
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </FilterSelect>
        <Button variant="secondary">Filter</Button>
        {(q || role || status) && <Link href="/admin/users" className={buttonClass("ghost")}>Clear</Link>}
      </form>

      {users.length === 0 ? (
        <EmptyState title="No users match these filters" />
      ) : (
        <Table>
          <thead>
            <tr><th>Name</th><th>Email</th><th className="hidden md:table-cell">Phone</th><th>Role</th><th>Status</th><th className="hidden lg:table-cell">Last login</th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={String(u._id)} className="hover:bg-background/60">
                <td>
                  <Link href={`/admin/users/${u._id}`} className="font-medium text-brand hover:underline">{u.name}</Link>
                  {String(u._id) === me.id && <span className="ml-1.5 text-xs text-muted">(you)</span>}
                </td>
                <td className="text-muted">{u.email}</td>
                <td className="hidden text-muted md:table-cell">{u.phone || "—"}</td>
                <td>{roleName.get(String(u.roleId)) ?? "—"}</td>
                <td>
                  {u.status === "active" ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}
                  {u.lockedUntil && u.lockedUntil > new Date() && <span className="ml-1"><Badge tone="amber">Locked</Badge></span>}
                </td>
                <td className="hidden text-muted lg:table-cell">{fmtDateTime(u.lastLoginAt)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
