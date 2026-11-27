"use server";
import { z } from "zod";
import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { assertPermission, PermissionError, type CurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { actionError, formObject } from "@/lib/action-utils";
import { firstIssue, type FormState } from "@/lib/form";
import { fmtDay, parseDay, todayUTC } from "@/lib/master";
import { canEditItinerary } from "@/lib/itineraries";
import { Itinerary } from "@/models/Itinerary";
import { FollowUp } from "@/models/FollowUp";

const isId = (v: string) => mongoose.isValidObjectId(v);

/** The itinerary, if the user may work on it (own, or any with "edit others"). */
async function quoteFor(me: CurrentUser, itineraryId: unknown) {
  const it = isId(String(itineraryId)) ? await Itinerary.findById(itineraryId).select("createdBy number").lean() : null;
  if (!it) return null;
  if (!canEditItinerary(me, it.createdBy)) throw new PermissionError("You can only add follow-ups to your own itineraries.");
  return it;
}

function refresh(itineraryId: unknown) {
  revalidatePath(`/itineraries/${itineraryId}`);
  revalidatePath("/itineraries");
  revalidatePath("/");
}

const addSchema = z.object({
  due: z.string().refine((s) => !!parseDay(s), "Choose the follow-up date."),
  note: z.string().trim().min(2, "Write what to follow up about.").max(300),
});

export async function addFollowUp(itineraryId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("itineraries", "edit");
    const parsed = addSchema.safeParse(formObject(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const due = parseDay(parsed.data.due)!;
    if (due < todayUTC()) return { error: "The follow-up date can't be in the past." };
    await dbConnect();
    const it = await quoteFor(me, itineraryId);
    if (!it) return { error: "Itinerary not found." };
    const f = await FollowUp.create({ itineraryId, ownerId: it.createdBy, dueAt: due, note: parsed.data.note, createdBy: me.id });
    await logActivity(me, "itineraries", "follow-up", `Follow-up on ${it.number} for ${fmtDay(due)}: ${parsed.data.note}`, { entityId: String(f._id) });
  } catch (e) {
    return actionError(e);
  }
  refresh(itineraryId);
  return { ok: true, message: "Follow-up added." };
}

/** Marks a follow-up done (with what happened) or not done again. */
export async function setFollowUpDone(id: string, done: boolean, result = ""): Promise<FormState> {
  try {
    const me = await assertPermission("itineraries", "edit");
    await dbConnect();
    const f = isId(id) ? await FollowUp.findById(id).select("itineraryId note").lean() : null;
    if (!f) return { error: "Follow-up not found." };
    const it = await quoteFor(me, f.itineraryId);
    if (!it) return { error: "Itinerary not found." };
    const r = String(result ?? "").trim().slice(0, 300);
    await FollowUp.updateOne(
      { _id: id },
      done ? { done: true, doneAt: new Date(), doneBy: me.id, result: r } : { done: false, doneAt: null, doneBy: null, result: "" },
    );
    await logActivity(me, "itineraries", done ? "follow-up-done" : "follow-up-reopen", `${done ? "Done" : "Reopened"}: follow-up on ${it.number} (${f.note})${r ? ` - ${r}` : ""}`, { entityId: id });
    refresh(f.itineraryId);
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

export async function deleteFollowUp(id: string): Promise<FormState> {
  try {
    const me = await assertPermission("itineraries", "edit");
    await dbConnect();
    const f = isId(id) ? await FollowUp.findById(id).select("itineraryId note dueAt").lean() : null;
    if (!f) return { error: "Follow-up not found." };
    const it = await quoteFor(me, f.itineraryId);
    if (!it) return { error: "Itinerary not found." };
    await FollowUp.deleteOne({ _id: id });
    await logActivity(me, "itineraries", "follow-up-delete", `Removed follow-up on ${it.number} for ${fmtDay(f.dueAt)} (${f.note})`, { entityId: id });
    refresh(f.itineraryId);
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}
