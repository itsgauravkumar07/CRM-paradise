"use server";
import { z } from "zod";
import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { assertPermission } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { actionError, formObject } from "@/lib/action-utils";
import { firstIssue, type FormState } from "@/lib/form";
import { objectId, optionalObjectId } from "@/lib/zod-helpers";
import { DayPlan } from "@/models/DayPlan";
import { City } from "@/models/City";
import { CabRoute } from "@/models/CabRoute";
import { Activity } from "@/models/Activity";

const dayPlanSchema = z.object({
  title: z.string().min(3, "Enter a title, e.g. Srinagar → Gulmarg day trip.").max(120),
  destinationId: objectId("Choose a destination."),
  cityId: objectId("Choose the city the day starts in."),
  overnightCityId: optionalObjectId,
  cab: z.enum(["none", "day", "route"], { error: "Choose the cab for this day." }),
  cabRouteId: optionalObjectId,
  description: z.string().min(10, "Write the day description clients will read.").max(5000),
  notes: z.string().max(2000).optional().default(""),
});

function paths(id?: string) {
  revalidatePath("/master-data");
  revalidatePath("/master-data/day-plans");
  if (id) revalidatePath(`/master-data/day-plans/${id}`);
}

export async function saveDayPlan(dayPlanId: string | null, _: FormState, fd: FormData): Promise<FormState> {
  let newId: string | null = null;
  try {
    const me = await assertPermission("masterData", dayPlanId ? "edit" : "create");
    const parsed = dayPlanSchema.safeParse(formObject(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const d = parsed.data;
    // formObject keeps one value per name; checkboxes need all of them.
    const activityIds = [...new Set(fd.getAll("activityIds").map(String))].filter((v) => mongoose.isValidObjectId(v));
    await dbConnect();

    const cityIds = [d.cityId, d.overnightCityId].filter((c): c is string => !!c);
    if ((await City.countDocuments({ _id: { $in: cityIds }, destinationId: d.destinationId })) !== new Set(cityIds).size)
      return { error: "Choose cities from this destination." };
    if (d.cab === "route") {
      if (!d.cabRouteId) return { error: "Choose the cab route, or pick Full-day cab." };
      if (!(await CabRoute.exists({ _id: d.cabRouteId, destinationId: d.destinationId }))) return { error: "Choose a route from this destination." };
    }
    if (activityIds.length && (await Activity.countDocuments({ _id: { $in: activityIds }, destinationId: d.destinationId })) !== activityIds.length)
      return { error: "Some activities are not in this destination. Untick them and try again." };

    const data = { ...d, cabRouteId: d.cab === "route" ? d.cabRouteId : null, activityIds };
    if (dayPlanId) {
      const before = await DayPlan.findByIdAndUpdate(dayPlanId, data).lean();
      if (!before) return { error: "Day plan not found." };
      await logActivity(me, "masterData", "edit", `Updated day plan ${data.title}`, { entityId: dayPlanId, before, after: data });
    } else {
      const p = await DayPlan.create(data);
      newId = String(p._id);
      await logActivity(me, "masterData", "create", `Created day plan ${p.title}`, { entityId: newId, after: data });
    }
  } catch (e) {
    return actionError(e, "This destination already has a day plan with that title.");
  }
  paths(dayPlanId ?? undefined);
  if (newId) redirect(`/master-data/day-plans/${newId}?created=1`);
  return { ok: true, message: "Saved." };
}

export async function setDayPlanActive(dayPlanId: string, active: boolean): Promise<FormState> {
  try {
    const me = await assertPermission("masterData", "edit");
    await dbConnect();
    const p = await DayPlan.findByIdAndUpdate(dayPlanId, { active }).lean();
    if (!p) return { error: "Day plan not found." };
    await logActivity(me, "masterData", active ? "activate" : "deactivate", `${active ? "Activated" : "Deactivated"} day plan ${p.title}`, { entityId: dayPlanId });
  } catch (e) {
    return actionError(e);
  }
  paths(dayPlanId);
  return { ok: true };
}
