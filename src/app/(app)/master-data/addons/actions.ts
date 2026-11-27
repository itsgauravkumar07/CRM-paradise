"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { assertPermission } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { actionError, formObject } from "@/lib/action-utils";
import { firstIssue, type FormState } from "@/lib/form";
import { optionalObjectId } from "@/lib/zod-helpers";
import { AddOn } from "@/models/AddOn";
import { Destination } from "@/models/Destination";

const addOnSchema = z.object({
  name: z.string().min(2, "Enter the add-on name.").max(120),
  kind: z.enum(["visa", "insurance", "permit", "guide", "other"], { error: "Choose a type." }),
  destinationId: optionalObjectId,
  description: z.string().max(3000).optional().default(""),
  processingDays: z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 365) {
        ctx.addIssue({ code: "custom", message: "Processing time must be a whole number of days." });
        return z.NEVER;
      }
      return n;
    }),
  documents: z.string().optional(),
  notes: z.string().max(2000).optional().default(""),
});

function paths(id?: string) {
  revalidatePath("/master-data");
  revalidatePath("/master-data/addons");
  if (id) revalidatePath(`/master-data/addons/${id}`);
}

export async function saveAddOn(addOnId: string | null, _: FormState, fd: FormData): Promise<FormState> {
  let newId: string | null = null;
  try {
    const me = await assertPermission("masterData", addOnId ? "edit" : "create");
    const parsed = addOnSchema.safeParse(formObject(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    if (parsed.data.destinationId && !(await Destination.exists({ _id: parsed.data.destinationId })))
      return { error: "Choose a destination, or All destinations." };
    const isVisa = parsed.data.kind === "visa";
    const data = {
      ...parsed.data,
      processingDays: isVisa ? parsed.data.processingDays : null,
      // One per line (commas allowed inside a line, e.g. "Bank statement, last 6 months").
      documents: isVisa ? [...new Set((parsed.data.documents ?? "").split("\n").map((d) => d.trim()).filter(Boolean))].slice(0, 30) : [],
    };
    if (addOnId) {
      const before = await AddOn.findById(addOnId).lean();
      if (!before) return { error: "Add-on not found." };
      await AddOn.updateOne({ _id: addOnId }, data);
      await logActivity(me, "masterData", "edit", `Updated add-on ${data.name}`, { entityId: addOnId, before, after: data });
    } else {
      const a = await AddOn.create(data);
      newId = String(a._id);
      await logActivity(me, "masterData", "create", `Created add-on ${a.name}`, { entityId: newId, after: data });
    }
  } catch (e) {
    return actionError(e, "An add-on with that name already exists for this destination.");
  }
  paths(addOnId ?? undefined);
  if (newId) redirect(`/master-data/addons/${newId}?created=1`);
  return { ok: true, message: "Saved." };
}

export async function setAddOnActive(addOnId: string, active: boolean): Promise<FormState> {
  try {
    const me = await assertPermission("masterData", "edit");
    await dbConnect();
    const a = await AddOn.findByIdAndUpdate(addOnId, { active }).lean();
    if (!a) return { error: "Add-on not found." };
    await logActivity(me, "masterData", active ? "activate" : "deactivate", `${active ? "Activated" : "Deactivated"} add-on ${a.name}`, { entityId: addOnId });
  } catch (e) {
    return actionError(e);
  }
  paths(addOnId);
  return { ok: true };
}
