"use server";
import { z } from "zod";
import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { Role } from "@/models/Role";
import { User } from "@/models/User";
import { assertPermission, PermissionError } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { firstIssue, type FormState } from "@/lib/form";
import { ACTIONS, MODULES, PRICING_VISIBILITY, type Action, type Permissions, type PricingVisibility } from "@/lib/permissions";

const schema = z.object({
  name: z.string().trim().min(2, "Enter a role name.").max(40),
  description: z.string().trim().max(200).optional().default(""),
  pricingVisibility: z.enum(PRICING_VISIBILITY.map((p) => p.key) as [PricingVisibility, ...PricingVisibility[]], {
    error: "Choose a pricing visibility.",
  }),
});

/** Reads `perm.<module>.<action>` checkboxes. Any action implies View. */
function readPermissions(fd: FormData): Permissions {
  const out: Permissions = {};
  for (const m of MODULES) {
    const acts = ACTIONS.filter((a) => fd.get(`perm.${m.key}.${a}`) === "on");
    if (acts.length && !acts.includes("view")) acts.unshift("view");
    if (acts.length) out[m.key] = acts as Action[];
  }
  return out;
}

function handle(e: unknown): FormState {
  if (e instanceof PermissionError) return { error: e.message };
  if (e && typeof e === "object" && "code" in e && e.code === 11000) return { error: "A role with this name already exists." };
  throw e;
}

export async function saveRole(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  let newId: string | null = null;
  try {
    const me = await assertPermission("users", id ? "edit" : "create");
    const parsed = schema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const data = {
      name: parsed.data.name,
      description: parsed.data.description,
      permissions: readPermissions(fd),
      flags: {
        pricingVisibility: parsed.data.pricingVisibility,
        editOthers: fd.get("editOthers") === "on",
        approveLowMargin: fd.get("approveLowMargin") === "on",
      },
    };
    await dbConnect();
    if (id) {
      const before = await Role.findById(id).lean();
      if (!before) return { error: "Role not found." };
      if (before.isSystem) return { error: "The Admin role always has full access and can't be changed." };
      await Role.updateOne({ _id: id }, data);
      await logActivity(me, "roles", "edit", `Updated role ${data.name}`, {
        entityId: id,
        before: { name: before.name, permissions: before.permissions, flags: before.flags },
        after: data,
      });
    } else {
      const role = await Role.create(data);
      newId = String(role._id);
      await logActivity(me, "roles", "create", `Created role ${data.name}`, { entityId: newId, after: data });
    }
  } catch (e) {
    return handle(e);
  }
  revalidatePath("/admin/roles");
  // Redirect so the page re-reads the role and shows the confirmation.
  redirect(`/admin/roles/${newId ?? id}?saved=${Date.now()}`);
}

export async function duplicateRole(id: string) {
  const me = await assertPermission("users", "create");
  await dbConnect();
  const src = await Role.findById(id).lean();
  if (!src) throw new Error("Role not found.");
  let name = `${src.name} (copy)`;
  for (let i = 2; await Role.exists({ name }); i++) name = `${src.name} (copy ${i})`;
  const role = await Role.create({ name, description: src.description, permissions: src.permissions, flags: src.flags });
  await logActivity(me, "roles", "create", `Duplicated role ${src.name} as ${name}`, { entityId: String(role._id) });
  revalidatePath("/admin/roles");
  redirect(`/admin/roles/${role._id}`);
}

export async function deleteRole(id: string): Promise<FormState> {
  try {
    const me = await assertPermission("users", "delete");
    if (!mongoose.isValidObjectId(id)) return { error: "Role not found." };
    await dbConnect();
    const role = await Role.findById(id).lean();
    if (!role) return { error: "Role not found." };
    if (role.isSystem) return { error: "The Admin role can't be deleted." };
    const n = await User.countDocuments({ roleId: id });
    if (n > 0) return { error: `${n} user${n === 1 ? " has" : "s have"} this role. Move them to another role first.` };
    await Role.deleteOne({ _id: id });
    await logActivity(me, "roles", "delete", `Deleted role ${role.name}`, { entityId: id, before: role });
  } catch (e) {
    return handle(e);
  }
  revalidatePath("/admin/roles");
  redirect("/admin/roles");
}
