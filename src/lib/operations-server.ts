import "server-only";
import { can, type Permissions } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { Role } from "@/models/Role";
import { User } from "@/models/User";

/** Active users who can work on operations (the Admin role always can). */
export async function opsUsers(): Promise<{ id: string; name: string }[]> {
  await dbConnect();
  const roles = await Role.find().select("permissions isSystem").lean();
  const roleIds = roles.filter((r) => r.isSystem || can(r.permissions as Permissions, "operations", "edit")).map((r) => r._id);
  const users = await User.find({ status: "active", roleId: { $in: roleIds } }).sort({ name: 1 }).select("name").lean();
  return users.map((u) => ({ id: String(u._id), name: u.name }));
}
