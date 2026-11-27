"use server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { User } from "@/models/User";
import { Role } from "@/models/Role";
import { assertPermission, PermissionError } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { firstIssue, type FormState } from "@/lib/form";

const base = {
  name: z.string().trim().min(2, "Enter the full name."),
  email: z.email("Enter a valid email.").transform((e) => e.toLowerCase()),
  phone: z.string().trim().max(20).optional().default(""),
  roleId: z.string().refine((v) => mongoose.isValidObjectId(v), "Choose a role."),
};
const tempPassword = z.string().min(8, "Temporary password must be at least 8 characters.");

const createSchema = z.object({ ...base, password: tempPassword });
const updateSchema = z.object(base);

async function adminRoleIds() {
  return (await Role.find({ isSystem: true }).select("_id").lean()).map((r) => String(r._id));
}

/** True when `userId` is the only active user on a system (Admin) role. */
async function isLastActiveAdmin(userId: string) {
  const ids = await adminRoleIds();
  const user = await User.findById(userId).lean();
  if (!user || user.status !== "active" || !ids.includes(String(user.roleId))) return false;
  const count = await User.countDocuments({ status: "active", roleId: { $in: ids } });
  return count <= 1;
}

function handle(e: unknown): FormState {
  if (e instanceof PermissionError) return { error: e.message };
  if (e && typeof e === "object" && "code" in e && e.code === 11000) return { error: "A user with this email already exists." };
  throw e;
}

export async function createUser(_: FormState, fd: FormData): Promise<FormState> {
  let id: string;
  try {
    const me = await assertPermission("users", "create");
    const parsed = createSchema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    if (!(await Role.exists({ _id: parsed.data.roleId }))) return { error: "Choose a role." };
    if (await User.exists({ email: parsed.data.email })) return { error: "A user with this email already exists." };
    const { password, ...data } = parsed.data;
    const user = await User.create({ ...data, passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true });
    id = String(user._id);
    await logActivity(me, "users", "create", `Created user ${user.name} (${user.email})`, { entityId: id, after: data });
  } catch (e) {
    return handle(e);
  }
  revalidatePath("/admin/users");
  redirect(`/admin/users/${id}?created=1`);
}

export async function updateUser(id: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("users", "edit");
    const parsed = updateSchema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    const before = await User.findById(id).lean();
    if (!before) return { error: "User not found." };
    if (!(await Role.exists({ _id: parsed.data.roleId }))) return { error: "Choose a role." };
    if (await User.exists({ email: parsed.data.email, _id: { $ne: id } }))
      return { error: "A user with this email already exists." };
    const roleChanged = String(before.roleId) !== parsed.data.roleId;
    if (roleChanged && (await isLastActiveAdmin(id)))
      return { error: "This is the last active admin. Make someone else an admin first." };
    await User.updateOne({ _id: id }, parsed.data);
    await logActivity(me, "users", "edit", `Updated user ${parsed.data.name}`, {
      entityId: id,
      before: { name: before.name, email: before.email, phone: before.phone, roleId: String(before.roleId) },
      after: parsed.data,
    });
  } catch (e) {
    return handle(e);
  }
  revalidatePath("/admin/users");
  return { ok: true, message: "Saved." };
}

export async function setUserStatus(id: string, status: "active" | "inactive"): Promise<FormState> {
  try {
    const me = await assertPermission("users", "edit");
    await dbConnect();
    if (status === "inactive") {
      if (id === me.id) return { error: "You can't deactivate your own account." };
      if (await isLastActiveAdmin(id)) return { error: "This is the last active admin." };
    }
    const user = await User.findByIdAndUpdate(
      id,
      // Deactivation also ends any open sessions.
      status === "inactive" ? { status, $inc: { sessionVersion: 1 } } : { status },
      { new: true },
    ).lean();
    if (!user) return { error: "User not found." };
    await logActivity(me, "users", status === "active" ? "activate" : "deactivate", `${status === "active" ? "Reactivated" : "Deactivated"} ${user.name}`, { entityId: id });
  } catch (e) {
    return handle(e);
  }
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${id}`);
  return { ok: true, message: status === "active" ? "User reactivated." : "User deactivated." };
}

export async function resetPassword(id: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("users", "edit");
    const parsed = tempPassword.safeParse(fd.get("password"));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    const user = await User.findByIdAndUpdate(id, {
      passwordHash: await bcrypt.hash(parsed.data, 12),
      mustChangePassword: true,
      failedLogins: 0,
      lockedUntil: null,
      $inc: { sessionVersion: 1 },
    }).lean();
    if (!user) return { error: "User not found." };
    await logActivity(me, "users", "reset-password", `Reset password for ${user.name}`, { entityId: id });
  } catch (e) {
    return handle(e);
  }
  return { ok: true, message: "Password reset. Share the temporary password with the user; they must change it at next sign-in." };
}
