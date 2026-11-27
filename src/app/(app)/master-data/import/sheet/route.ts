import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { logActivity } from "@/lib/activity";
import { buildMasterSheet } from "@/lib/master-sheet/export";

/**
 * Downloads the master sheet (.xlsx): ?destination=<id> for one destination (else all), ?empty=1 for a blank one.
 * With data: masterData:export. Blank: anyone who may import (create / edit) or export.
 */
export async function GET(req: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return new Response("Please sign in.", { status: 401 });
  const p = me.role.permissions;
  const empty = req.nextUrl.searchParams.get("empty") === "1";
  const allowed = can(p, "masterData", "export") || (empty && (can(p, "masterData", "create") || can(p, "masterData", "edit")));
  if (!allowed) return new Response("Your role can't download master data.", { status: 403 });
  const destinationId = req.nextUrl.searchParams.get("destination") || undefined;
  const { buffer, filename } = await buildMasterSheet(me, { destinationId, empty });
  if (!empty) await logActivity(me, "masterData", "export", `Downloaded the master sheet (${filename})`);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
