import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { User } from "@/models/User";
import { Role } from "@/models/Role";
import { fmtDateTime } from "@/lib/format";
import { Alert, Badge, Card, PageHeader } from "@/components/ui";
import { EditUserForm, ResetPasswordForm, StatusControl } from "../user-forms";

export const metadata = { title: "User" };

export default async function UserPage({ params, searchParams }: PageProps<"/admin/users/[id]">) {
  const me = await requirePermission("users");
  const { id } = await params;
  const { created } = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();

  await dbConnect();
  const u = await User.findById(id).lean();
  if (!u) notFound();
  const roles = (await Role.find().sort({ name: 1 }).lean()).map((r) => ({ id: String(r._id), name: r.name }));
  const user = {
    id: String(u._id),
    name: u.name,
    email: u.email,
    phone: u.phone ?? "",
    roleId: String(u.roleId),
    status: u.status,
  };
  const canEdit = can(me.role.permissions, "users", "edit");

  return (
    <div className="max-w-3xl">
      <Link href="/admin/users" className="text-muted hover:text-foreground">← Users</Link>
      <div className="mt-2">
        <PageHeader
          title={u.name}
          subtitle={`Last login: ${fmtDateTime(u.lastLoginAt)} · Created ${fmtDateTime(u.createdAt)}`}
          actions={u.status === "active" ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}
        />
      </div>
      {created && <div className="mb-4"><Alert tone="success">User created. Share the temporary password with them; they will be asked to change it at first sign-in.</Alert></div>}

      {canEdit ? (
        <div className="space-y-5">
          <EditUserForm roles={roles} user={user} />
          <div className="grid gap-5 md:grid-cols-2">
            <ResetPasswordForm userId={user.id} />
            <StatusControl user={user} isSelf={user.id === me.id} />
          </div>
        </div>
      ) : (
        <Card className="space-y-2 p-6">
          <p><span className="text-muted">Email:</span> {u.email}</p>
          <p><span className="text-muted">Phone:</span> {u.phone || "—"}</p>
          <p><span className="text-muted">Role:</span> {roles.find((r) => r.id === user.roleId)?.name}</p>
        </Card>
      )}
    </div>
  );
}
