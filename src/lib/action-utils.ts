import "server-only";
import { PermissionError } from "@/lib/auth";
import type { FormState } from "@/lib/form";

/** Turns expected failures into a form message; rethrows anything unexpected (incl. redirects). */
export function actionError(e: unknown, duplicateMessage = "This already exists."): FormState {
  if (e instanceof PermissionError) return { error: e.message };
  if (e && typeof e === "object" && "code" in e && e.code === 11000) return { error: duplicateMessage };
  throw e;
}

/** FormData → plain object of trimmed strings (checkbox "on" kept as is). */
export function formObject(fd: FormData) {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v.trim();
  return o;
}
