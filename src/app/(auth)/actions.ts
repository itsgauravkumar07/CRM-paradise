"use server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { redirect } from "next/navigation";
import { dbConnect } from "@/lib/db";
import { User } from "@/models/User";
import { Role } from "@/models/Role";
import { createSession, destroySession, getCurrentUser } from "@/lib/auth";
import { ensureDefaultRoles, hasAnyUser } from "@/lib/bootstrap";
import { logActivity } from "@/lib/activity";
import { firstIssue, type FormState } from "@/lib/form";

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

function safeNext(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  await dbConnect();
  const user = await User.findOne({ email }).select("+passwordHash");
  const generic = { error: "Email or password is incorrect." };
  if (!user) return generic;

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    return { error: `Too many failed attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.` };
  }

  if (!(await bcrypt.compare(password, user.passwordHash))) {
    user.failedLogins = (user.failedLogins ?? 0) + 1;
    if (user.failedLogins >= MAX_FAILED) {
      user.failedLogins = 0;
      user.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
      await user.save();
      await logActivity({ id: String(user._id), name: user.name }, "auth", "locked", `Account locked after ${MAX_FAILED} failed logins`);
      return { error: `Too many failed attempts. Account locked for ${LOCK_MINUTES} minutes.` };
    }
    await user.save();
    return generic;
  }

  if (user.status !== "active") return { error: "This account is inactive. Ask an admin to reactivate it." };

  user.failedLogins = 0;
  user.lockedUntil = null;
  user.lastLoginAt = new Date();
  await user.save();
  await createSession(String(user._id), user.sessionVersion);
  await logActivity({ id: String(user._id), name: user.name }, "auth", "login", "Signed in");
  redirect(user.mustChangePassword ? "/change-password" : safeNext(fd.get("next")));
}

export async function logout() {
  const user = await getCurrentUser();
  if (user) {
    // Invalidate server-side too: any copy of the old cookie stops working.
    await User.updateOne({ _id: user.id }, { $inc: { sessionVersion: 1 } });
    await logActivity(user, "auth", "logout", "Signed out");
  }
  await destroySession();
  redirect("/login");
}

const passwordRule = z.string().min(8, "Password must be at least 8 characters.");

const setupSchema = z.object({
  name: z.string().trim().min(2, "Enter your name."),
  email: z.email("Enter a valid email."),
  phone: z.string().trim().optional(),
  password: passwordRule,
});

/** First run only: creates default roles and the first admin. */
export async function setupAdmin(_: FormState, fd: FormData): Promise<FormState> {
  if (await hasAnyUser()) return { error: "Setup is already complete. Please sign in." };
  const parsed = setupSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  await ensureDefaultRoles();
  const admin = await Role.findOne({ name: "Admin" }).lean();
  if (!admin) return { error: "Admin role missing." };
  const user = await User.create({
    ...parsed.data,
    email: parsed.data.email.toLowerCase(),
    passwordHash: await bcrypt.hash(parsed.data.password, 12),
    roleId: admin._id,
    mustChangePassword: false,
    lastLoginAt: new Date(),
  });
  await logActivity({ id: String(user._id), name: user.name }, "users", "create", "Initial admin created during setup");
  await createSession(String(user._id), user.sessionVersion);
  redirect("/");
}

const changeSchema = z
  .object({ current: z.string().min(1, "Enter your current password."), password: passwordRule, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { message: "The new passwords don't match." })
  .refine((d) => d.password !== d.current, { message: "Choose a password different from the current one." });

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const me = await getCurrentUser();
  if (!me) redirect("/login");
  const parsed = changeSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const user = await User.findById(me.id).select("+passwordHash");
  if (!user || !(await bcrypt.compare(parsed.data.current, user.passwordHash)))
    return { error: "Current password is incorrect." };
  user.passwordHash = await bcrypt.hash(parsed.data.password, 12);
  user.mustChangePassword = false;
  user.sessionVersion = (user.sessionVersion ?? 0) + 1; // signs out other devices
  await user.save();
  await createSession(String(user._id), user.sessionVersion);
  await logActivity(me, "auth", "password", "Changed own password");
  redirect("/");
}
