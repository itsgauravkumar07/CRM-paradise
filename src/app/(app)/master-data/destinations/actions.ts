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
import { photoLinks, isPhotoLink } from "@/lib/zod-helpers";
import { CURRENCIES } from "@/lib/master";
import { Destination } from "@/models/Destination";
import { City } from "@/models/City";
import { Hotel } from "@/models/Hotel";

const destSchema = z.object({
  name: z.string().min(2, "Enter the destination name.").max(80),
  type: z.enum(["domestic", "international"], { error: "Choose Domestic or International." }),
  country: z.string().min(2, "Enter the country."),
  currency: z.enum(CURRENCIES, { error: "Choose a currency." }),
  description: z.string().max(2000).optional().default(""),
  coverImage: z.union([z.literal(""), z.string().refine(isPhotoLink, "Cover image must be a full https:// link.")]).optional().default(""),
  images: z.string().optional(),
});

const id = (v: string) => mongoose.isValidObjectId(v);
const paths = (destId?: string) => {
  revalidatePath("/master-data");
  revalidatePath("/master-data/destinations");
  if (destId) revalidatePath(`/master-data/destinations/${destId}`);
};

export async function saveDestination(destId: string | null, _: FormState, fd: FormData): Promise<FormState> {
  let newId: string | null = null;
  try {
    const me = await assertPermission("masterData", destId ? "edit" : "create");
    const parsed = destSchema.safeParse(formObject(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const photos = photoLinks(parsed.data.images, 12);
    if ("error" in photos) return { error: photos.error };
    const data = { ...parsed.data, images: photos.urls };
    await dbConnect();
    if (destId) {
      const before = await Destination.findByIdAndUpdate(destId, data).lean();
      if (!before) return { error: "Destination not found." };
      await logActivity(me, "masterData", "edit", `Updated destination ${data.name}`, { entityId: destId, before, after: data });
    } else {
      const d = await Destination.create(data);
      newId = String(d._id);
      await logActivity(me, "masterData", "create", `Created destination ${d.name}`, { entityId: newId, after: data });
    }
  } catch (e) {
    return actionError(e, "A destination with this name already exists.");
  }
  paths(destId ?? undefined);
  if (newId) redirect(`/master-data/destinations/${newId}?created=1`);
  return { ok: true, message: "Saved." };
}

export async function setDestinationActive(destId: string, active: boolean): Promise<FormState> {
  try {
    const me = await assertPermission("masterData", "edit");
    await dbConnect();
    const d = await Destination.findByIdAndUpdate(destId, { active }).lean();
    if (!d) return { error: "Destination not found." };
    await logActivity(me, "masterData", active ? "activate" : "deactivate", `${active ? "Activated" : "Deactivated"} destination ${d.name}`, { entityId: destId });
  } catch (e) {
    return actionError(e);
  }
  paths(destId);
  return { ok: true, message: active ? "Destination is active again." : "Destination deactivated. It won't appear in new itineraries." };
}

// ---------- Cities

const citySchema = z.object({
  name: z.string().min(2, "Enter the city name.").max(80),
  codes: z.string().max(40).optional().default(""),
});

export async function addCity(destId: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("masterData", "create");
    if (!id(destId)) return { error: "Destination not found." };
    const parsed = citySchema.safeParse(formObject(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    const c = await City.create({ ...parsed.data, destinationId: destId });
    await logActivity(me, "masterData", "create", `Added city ${c.name}`, { entityId: String(c._id) });
  } catch (e) {
    return actionError(e, "This destination already has a city with that name.");
  }
  paths(destId);
  return { ok: true, message: "City added." };
}

export async function updateCity(cityId: string, _: FormState, fd: FormData): Promise<FormState> {
  let destId = "";
  try {
    const me = await assertPermission("masterData", "edit");
    const parsed = citySchema.safeParse(formObject(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    const before = await City.findByIdAndUpdate(cityId, parsed.data).lean();
    if (!before) return { error: "City not found." };
    destId = String(before.destinationId);
    await logActivity(me, "masterData", "edit", `Updated city ${parsed.data.name}`, { entityId: cityId, before, after: parsed.data });
  } catch (e) {
    return actionError(e, "This destination already has a city with that name.");
  }
  paths(destId);
  return { ok: true, message: "Saved." };
}

export async function deleteCity(cityId: string): Promise<FormState> {
  let destId = "";
  try {
    const me = await assertPermission("masterData", "delete");
    await dbConnect();
    const c = await City.findById(cityId).lean();
    if (!c) return { error: "City not found." };
    const n = await Hotel.countDocuments({ cityId });
    if (n) return { error: `${c.name} has ${n} hotel${n === 1 ? "" : "s"}. Move or delete them first.` };
    await City.deleteOne({ _id: cityId });
    destId = String(c.destinationId);
    await logActivity(me, "masterData", "delete", `Deleted city ${c.name}`, { entityId: cityId, before: c });
  } catch (e) {
    return actionError(e);
  }
  paths(destId);
  return { ok: true, message: "City deleted." };
}
