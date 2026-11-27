"use server";
import { z } from "zod";
import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { assertPermission } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { actionError, formObject } from "@/lib/action-utils";
import { firstIssue, type FormState } from "@/lib/form";
import { amount, checkbox, optionalObjectId, isPhotoLink } from "@/lib/zod-helpers";
import { Vehicle } from "@/models/Vehicle";
import { CabRoute } from "@/models/CabRoute";
import { City } from "@/models/City";
import { DayPlan } from "@/models/DayPlan";
import { Itinerary } from "@/models/Itinerary";

const isId = (v: string) => mongoose.isValidObjectId(v);
const paths = (destId?: string) => {
  revalidatePath("/master-data");
  revalidatePath("/master-data/cabs");
  if (destId) revalidatePath(`/master-data/cabs/${destId}`);
};

// ---------------- Vehicles

const vehicleSchema = z.object({
  name: z.string().min(2, "Enter the vehicle name, e.g. Innova Crysta.").max(60),
  capacity: z.coerce.number({ error: "Enter how many passengers it seats." }).int().min(1, "Seats must be at least 1.").max(60),
  luggage: amount,
  ac: checkbox,
  notes: z.string().max(300).optional().default(""),
  image: z.union([z.literal(""), z.string().refine(isPhotoLink, "The vehicle photo must be a full https:// link.")]).optional().default(""),
  active: checkbox,
});

export async function saveVehicle(destId: string, vehicleId: string | null, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("masterData", vehicleId ? "edit" : "create");
    if (!isId(destId)) return { error: "Destination not found." };
    const o = formObject(fd);
    if (!vehicleId) o.active = "on";
    const parsed = vehicleSchema.safeParse(o);
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    const data = { ...parsed.data, destinationId: destId };
    if (vehicleId) {
      const before = await Vehicle.findOneAndUpdate({ _id: vehicleId, destinationId: destId }, data).lean();
      if (!before) return { error: "Vehicle not found." };
      await logActivity(me, "masterData", "edit", `Updated vehicle ${data.name}`, { entityId: vehicleId, before, after: data });
    } else {
      const v = await Vehicle.create(data);
      await logActivity(me, "masterData", "create", `Added vehicle ${v.name}`, { entityId: String(v._id), after: data });
    }
  } catch (e) {
    return actionError(e, "This destination already has a vehicle with that name.");
  }
  paths(destId);
  return { ok: true, message: vehicleId ? "Vehicle saved." : "Vehicle added." };
}

export async function deleteVehicle(vehicleId: string): Promise<FormState> {
  let destId = "";
  try {
    const me = await assertPermission("masterData", "delete");
    await dbConnect();
    if (await Itinerary.exists({ $or: [{ vehicleId }, { "days.vehicleId": vehicleId }] }))
      return { error: "A quote uses this vehicle. Untick Active to hide it from new quotes instead." };
    const v = await Vehicle.findByIdAndDelete(vehicleId).lean();
    if (!v) return { error: "Vehicle not found." };
    destId = String(v.destinationId);
    await logActivity(me, "masterData", "delete", `Deleted vehicle ${v.name}`, { entityId: vehicleId, before: v });
  } catch (e) {
    return actionError(e);
  }
  paths(destId);
  return { ok: true };
}

// ---------------- Routes

const routeSchema = z.object({
  name: z.string().min(3, "Enter the route name, e.g. Srinagar Airport → Houseboat.").max(120),
  kind: z.enum(["transfer", "sightseeing", "intercity"], { error: "Choose the route type." }),
  fromCityId: optionalObjectId,
  toCityId: optionalObjectId,
  km: amount,
  hours: amount,
  active: checkbox,
});

export async function saveRoute(destId: string, routeId: string | null, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("masterData", routeId ? "edit" : "create");
    if (!isId(destId)) return { error: "Destination not found." };
    const o = formObject(fd);
    if (!routeId) o.active = "on";
    const parsed = routeSchema.safeParse(o);
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    const cityIds = [parsed.data.fromCityId, parsed.data.toCityId].filter((c): c is string => !!c);
    if (cityIds.length && (await City.countDocuments({ _id: { $in: cityIds }, destinationId: destId })) !== new Set(cityIds).size)
      return { error: "Choose cities from this destination." };
    const data = { ...parsed.data, destinationId: destId };
    if (routeId) {
      const before = await CabRoute.findOneAndUpdate({ _id: routeId, destinationId: destId }, data).lean();
      if (!before) return { error: "Route not found." };
      await logActivity(me, "masterData", "edit", `Updated cab route ${data.name}`, { entityId: routeId, before, after: data });
    } else {
      const r = await CabRoute.create(data);
      await logActivity(me, "masterData", "create", `Added cab route ${r.name}`, { entityId: String(r._id), after: data });
    }
  } catch (e) {
    return actionError(e, "This destination already has a route with that name.");
  }
  paths(destId);
  return { ok: true, message: routeId ? "Route saved." : "Route added." };
}

export async function deleteRoute(routeId: string): Promise<FormState> {
  let destId = "";
  try {
    const me = await assertPermission("masterData", "delete");
    await dbConnect();
    if (await Itinerary.exists({ "days.cabRouteId": routeId })) return { error: "A quote uses this route. Untick Active to hide it from new quotes instead." };
    if (await DayPlan.exists({ cabRouteId: routeId })) return { error: "A day plan uses this route. Change the day plan first, or untick Active." };
    const r = await CabRoute.findByIdAndDelete(routeId).lean();
    if (!r) return { error: "Route not found." };
    destId = String(r.destinationId);
    await logActivity(me, "masterData", "delete", `Deleted cab route ${r.name}`, { entityId: routeId, before: r });
  } catch (e) {
    return actionError(e);
  }
  paths(destId);
  return { ok: true };
}
