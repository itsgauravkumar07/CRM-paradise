import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { Role } from "@/models/Role";
import { PageHeader } from "@/components/ui";
import { CreateUserForm } from "../user-forms";

export const metadata = { title: "Add user" };

export default async function NewUserPage() {
  await requirePermission("users", "create");
  await dbConnect();
  const roles = (await Role.find().sort({ name: 1 }).lean()).map((r) => ({ id: String(r._id), name: r.name }));
  return (
    <div className="max-w-2xl">
      <Link href="/admin/users" className="text-muted hover:text-foreground">← Users</Link>
      <div className="mt-2"><PageHeader title="Add user" /></div>
      <CreateUserForm roles={roles} />
    </div>
  );
}
