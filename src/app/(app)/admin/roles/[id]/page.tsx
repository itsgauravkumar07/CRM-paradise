import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can, type Permissions, type RoleFlags } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { Role } from "@/models/Role";
import { User } from "@/models/User";
import { Alert, PageHeader } from "@/components/ui";
import { RoleForm } from "../role-form";

export const metadata = { title: "Role" };

export default async function RolePage({ params, searchParams }: PageProps<"/admin/roles/[id]">) {
  const me = await requirePermission("users");
  const { id } = await params;
  const { saved } = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await dbConnect();
  const r = await Role.findById(id).lean();
  if (!r) notFound();
  const userCount = await User.countDocuments({ roleId: id });
  const p = me.role.permissions;

  return (
    <div className="max-w-4xl">
      <Link href="/admin/roles" className="text-muted hover:text-foreground">← Roles</Link>
      <div className="mt-2">
        <PageHeader title={r.name} subtitle={`${userCount} user${userCount === 1 ? "" : "s"} with this role`} />
      </div>
      {saved && (
        <div className="mb-4">
          <Alert tone="success">Role saved. Changes apply to its users on their next page load.</Alert>
        </div>
      )}
      <RoleForm
        key={String(r.updatedAt)}
        role={{
          id: String(r._id),
          name: r.name,
          description: r.description ?? "",
          permissions: (r.permissions ?? {}) as Permissions,
          flags: {
            pricingVisibility: r.flags?.pricingVisibility ?? "final",
            editOthers: !!r.flags?.editOthers,
            approveLowMargin: !!r.flags?.approveLowMargin,
          } as RoleFlags,
          isSystem: !!r.isSystem,
        }}
        canEdit={can(p, "users", "edit")}
        canCreate={can(p, "users", "create")}
        canDelete={can(p, "users", "delete")}
        userCount={userCount}
      />
    </div>
  );
}
