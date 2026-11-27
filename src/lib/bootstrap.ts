import "server-only";
import { dbConnect } from "@/lib/db";
import { Role } from "@/models/Role";
import { User } from "@/models/User";
import { DEFAULT_ROLES } from "@/lib/permissions";

/** Creates the default roles the first time the app runs. */
export async function ensureDefaultRoles() {
  await dbConnect();
  if ((await Role.estimatedDocumentCount()) > 0) return;
  await Role.insertMany(DEFAULT_ROLES.map((r) => ({ ...r, isSystem: r.name === "Admin" })));
}

export async function hasAnyUser() {
  await dbConnect();
  return (await User.estimatedDocumentCount()) > 0;
}
