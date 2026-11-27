import "server-only";
import { ActivityLog } from "@/models/ActivityLog";

type Actor = { id: string; name: string } | null;

export async function logActivity(
  actor: Actor,
  module: string,
  action: string,
  summary: string,
  extra: { entityId?: string; before?: unknown; after?: unknown } = {},
) {
  try {
    await ActivityLog.create({
      userId: actor?.id,
      userName: actor?.name ?? "System",
      module,
      action,
      summary,
      entityId: extra.entityId ?? "",
      before: extra.before ?? null,
      after: extra.after ?? null,
    });
  } catch (e) {
    // Logging must never break the user's action.
    console.error("activity log failed", e);
  }
}
