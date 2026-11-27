"use server";
import { z } from "zod";
import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { assertPermission } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { actionError } from "@/lib/action-utils";
import { firstIssue } from "@/lib/form";
import { OPS_CHECKS, isOpsCheck, opsChecksFor } from "@/lib/operations";
import { opsUsers } from "@/lib/operations-server";
import { Itinerary } from "@/models/Itinerary";

type Simple = { ok?: boolean; error?: string; message?: string };
type OpsDoc = { assignedTo?: unknown; checks?: string[] | null; notes?: string | null } | null | undefined;

/** The whole ops object ($set on "ops.x" fails while ops is still null). */
const opsWith = (cur: OpsDoc, me: string, patch: { assignedTo?: string | null; checks?: string[]; notes?: string }) => ({
  assignedTo: cur?.assignedTo ?? null,
  checks: cur?.checks ?? [],
  notes: cur?.notes ?? "",
  ...patch,
  updatedAt: new Date(),
  updatedBy: me,
});
const isId = (v: string) => mongoose.isValidObjectId(v);

/** Operations works only on confirmed trips (any salesperson's). */
async function confirmedTrip(id: string) {
  const it = isId(id) ? await Itinerary.findById(id).select("number client status days addOnIds items ops").lean() : null;
  if (!it) return { error: "Itinerary not found." } as const;
  if (it.status !== "confirmed") return { error: "Operations can only work on confirmed trips." } as const;
  return { it } as const;
}

function refresh(id: string) {
  revalidatePath(`/itineraries/${id}`);
  revalidatePath("/operations");
  revalidatePath("/");
}

/** Assigns the trip to an operations user ("" = nobody). */
export async function assignOps(id: string, userId: string): Promise<Simple> {
  try {
    const me = await assertPermission("operations", "edit");
    await dbConnect();
    const found = await confirmedTrip(id);
    if ("error" in found) return { error: found.error };
    const { it } = found;
    let name = "nobody";
    if (userId) {
      const u = (await opsUsers()).find((x) => x.id === userId);
      if (!u) return { error: "Choose an active user who works in operations." };
      name = u.name;
    }
    const before = it.ops?.assignedTo ? String(it.ops.assignedTo) : null;
    // strict: false: a running dev server may hold the model from before `ops` existed.
    await Itinerary.updateOne(
      { _id: id },
      { $set: { ops: opsWith(it.ops, me.id, { assignedTo: userId || null }) } },
      { strict: false },
    );
    await logActivity(me, "operations", "assign", `${it.number} (${it.client?.name ?? ""}) assigned to ${name}`, {
      entityId: id, before: { assignedTo: before }, after: { assignedTo: userId || null },
    });
    refresh(id);
    return { ok: true };
  } catch (e) {
    return actionError(e) ?? {};
  }
}

const saveSchema = z.object({
  checks: z.array(z.string()).max(OPS_CHECKS.length),
  notes: z.string().max(3000, "Keep the notes under 3,000 characters."),
});

/** Saves the booking checklist and the operations notes. */
export async function saveOps(id: string, checks: string[], notes: string): Promise<Simple> {
  try {
    const me = await assertPermission("operations", "edit");
    const parsed = saveSchema.safeParse({ checks, notes });
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    const found = await confirmedTrip(id);
    if ("error" in found) return { error: found.error };
    const { it } = found;
    const needed = new Set(opsChecksFor(it));
    const ticked = [...new Set(parsed.data.checks)].filter((c) => isOpsCheck(c) && needed.has(c));
    const before = { checks: it.ops?.checks ?? [], notes: it.ops?.notes ?? "" };
    const after = { checks: ticked, notes: parsed.data.notes.trim() };
    await Itinerary.updateOne(
      { _id: id },
      { $set: { ops: opsWith(it.ops, me.id, after) } },
      { strict: false },
    );
    const label = (k: string) => OPS_CHECKS.find((c) => c.key === k)?.label ?? k;
    const added = after.checks.filter((c) => !before.checks.includes(c)).map(label);
    const summary = `Operations update on ${it.number}: ${after.checks.length} of ${needed.size} done${added.length ? ` (${added.join(", ")})` : ""}`;
    await logActivity(me, "operations", "edit", summary, { entityId: id, before, after });
    refresh(id);
    return { ok: true, message: after.checks.length === needed.size ? "Saved. Everything is booked: the trip is ready." : "Saved." };
  } catch (e) {
    return actionError(e) ?? {};
  }
}
