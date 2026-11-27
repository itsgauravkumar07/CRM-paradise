import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { dbConnect } from "@/lib/db";
import { User } from "@/models/User";
import { Role } from "@/models/Role";
import { SESSION_COOKIE, sessionCookieOptions, signSession, verifySession } from "@/lib/session-token";
import { ACTIONS, MODULES, can, type Action, type ModuleKey, type Permissions, type RoleFlags } from "@/lib/permissions";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  mustChangePassword: boolean;
  role: { id: string; name: string; permissions: Permissions; flags: RoleFlags; isSystem: boolean };
};

export async function createSession(uid: string, sv: number) {
  (await cookies()).set(SESSION_COOKIE, await signSession({ uid, sv }), sessionCookieOptions);
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

const ALL_PERMISSIONS = Object.fromEntries(MODULES.map((m) => [m.key, [...ACTIONS]])) as Permissions;

/** The signed-in user, or null. Checked against the DB on every request (deactivation takes effect immediately). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  await dbConnect();
  const user = await User.findById(session.uid).lean();
  if (!user || user.status !== "active" || user.sessionVersion !== session.sv) return null;
  const role = await Role.findById(user.roleId).lean();
  if (!role) return null;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    mustChangePassword: user.mustChangePassword,
    role: {
      id: String(role._id),
      name: role.name,
      // The system Admin role always has every permission, including modules added after it was created.
      permissions: role.isSystem ? ALL_PERMISSIONS : ((role.permissions ?? {}) as Permissions),
      flags: {
        pricingVisibility: role.flags?.pricingVisibility ?? "final",
        editOthers: !!role.flags?.editOthers,
        approveLowMargin: !!role.flags?.approveLowMargin,
      } as RoleFlags,
      isSystem: !!role.isSystem,
    },
  };
});

/** For pages: redirects to login when signed out. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** For pages: redirects to /forbidden without the permission. */
export async function requirePermission(module: ModuleKey, action: Action = "view") {
  const user = await requireUser();
  if (!can(user.role.permissions, module, action)) redirect("/forbidden");
  return user;
}

export class PermissionError extends Error {}

/** For server actions: throws instead of redirecting so the form can show the message. */
export async function assertPermission(module: ModuleKey, action: Action = "view") {
  const user = await getCurrentUser();
  if (!user) throw new PermissionError("Your session has expired. Please sign in again.");
  if (!can(user.role.permissions, module, action)) throw new PermissionError("You don't have permission to do this.");
  return user;
}
