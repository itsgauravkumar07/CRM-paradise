"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { assertPermission } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { actionError, formObject } from "@/lib/action-utils";
import { firstIssue, type FormState } from "@/lib/form";
import { ACTIVITY_CATEGORIES } from "@/lib/master";
import { objectId, photoLinks } from "@/lib/zod-helpers";
import { Activity } from "@/models/Activity";
import { City } from "@/models/City";
import { DayPlan } from "@/models/DayPlan";

const activitySchema = z.object({
  name: z.string().min(2, "Enter the activity name.").max(120),
  cityId: objectId("Choose a city."),
  category: z.enum(ACTIVITY_CATEGORIES, { error: "Choose a category." }),
  duration: z.string().max(40).optional().default(""),
  description: z.string().max(3000).optional().default(""),
  images: z.string().optional(),
  notes: z.string().max(2000).optional().default(""),
});

function paths(id?: string) {
  revalidatePath("/master-data");
  revalidatePath("/master-data/activities");
  if (id) revalidatePath(`/master-data/activities/${id}`);
}

export async function saveActivity(activityId: string | null, _: FormState, fd: FormData): Promise<FormState> {
  let newId: string | null = null;
  try {
    const me = await assertPermission("masterData", activityId ? "edit" : "create");
    const parsed = activitySchema.safeParse(formObject(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    const city = await City.findById(parsed.data.cityId).lean();
    if (!city) return { error: "Choose a city." };
    const photos = photoLinks(parsed.data.images);
    if ("error" in photos) return { error: photos.error };
    const images = photos.urls;
    const data = { ...parsed.data, destinationId: city.destinationId, images };
    if (activityId) {
      const before = await Activity.findById(activityId).lean();
      if (!before) return { error: "Activity not found." };
      if (String(before.destinationId) !== String(city.destinationId) && (await DayPlan.exists({ activityIds: activityId })))
        return { error: "Day plans in the old destination use this activity. Remove it from them before moving it." };
      await Activity.updateOne({ _id: activityId }, data);
      await logActivity(me, "masterData", "edit", `Updated activity ${data.name}`, { entityId: activityId, before, after: data });
    } else {
      const a = await Activity.create(data);
      newId = String(a._id);
      await logActivity(me, "masterData", "create", `Created activity ${a.name}`, { entityId: newId, after: data });
    }
  } catch (e) {
    return actionError(e, "This city already has an activity with that name.");
  }
  paths(activityId ?? undefined);
  if (newId) redirect(`/master-data/activities/${newId}?created=1`);
  return { ok: true, message: "Saved." };
}

export async function setActivityActive(activityId: string, active: boolean): Promise<FormState> {
  try {
    const me = await assertPermission("masterData", "edit");
    await dbConnect();
    const a = await Activity.findByIdAndUpdate(activityId, { active }).lean();
    if (!a) return { error: "Activity not found." };
    await logActivity(me, "masterData", active ? "activate" : "deactivate", `${active ? "Activated" : "Deactivated"} activity ${a.name}`, { entityId: activityId });
  } catch (e) {
    return actionError(e);
  }
  paths(activityId);
  return { ok: true };
}
