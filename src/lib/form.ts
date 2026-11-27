export type FormState = { ok?: boolean; error?: string; message?: string } | undefined;

export function firstIssue(err: { issues: { message: string; path: PropertyKey[] }[] }) {
  const i = err.issues[0];
  return i ? i.message : "Invalid input";
}
