import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { RoleForm } from "../role-form";

export const metadata = { title: "New role" };

export default async function NewRolePage() {
  await requirePermission("users", "create");
  return (
    <div className="max-w-4xl">
      <Link href="/admin/roles" className="text-muted hover:text-foreground">← Roles</Link>
      <div className="mt-2"><PageHeader title="New role" /></div>
      <RoleForm
        role={{
          id: null,
          name: "",
          description: "",
          permissions: { itineraries: ["view"] },
          flags: { pricingVisibility: "final", editOthers: false, approveLowMargin: false },
          isSystem: false,
        }}
        canEdit
        canCreate={false}
        canDelete={false}
        userCount={0}
      />
    </div>
  );
}
