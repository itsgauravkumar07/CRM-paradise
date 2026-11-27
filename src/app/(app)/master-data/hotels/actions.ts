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
import { photoLinks } from "@/lib/zod-helpers";
import { HOTEL_CATEGORIES } from "@/lib/master";
import { Hotel } from "@/models/Hotel";
import { City } from "@/models/City";

const lines = (s: string | undefined) =>
  [...new Set((s ?? "").split(/[\n,]/).map((x) => x.trim()).filter(Boolean))];

const hotelSchema = z.object({
  name: z.string().min(2, "Enter the hotel name.").max(120),
  cityId: z.string().refine((v) => mongoose.isValidObjectId(v), "Choose a city."),
  category: z.enum(HOTEL_CATEGORIES, { error: "Choose a category." }),
  stars: z.coerce.number().int().min(0).max(7).default(3),
  address: z.string().max(300).optional().default(""),
  phone: z.string().max(40).optional().default(""),
  email: z.union([z.literal(""), z.email("Enter a valid email or leave it blank.")]).optional().default(""),
  checkIn: z.string().max(10).optional().default("12:00"),
  checkOut: z.string().max(10).optional().default("11:00"),
  roomTypes: z.string().optional(),
  amenities: z.string().optional(),
  images: z.string().optional(),
  notes: z.string().max(2000).optional().default(""),
});

function revalidateHotel(hotelId?: string) {
  revalidatePath("/master-data");
  revalidatePath("/master-data/hotels");
  if (hotelId) revalidatePath(`/master-data/hotels/${hotelId}`);
}

export async function saveHotel(hotelId: string | null, _: FormState, fd: FormData): Promise<FormState> {
  let newId: string | null = null;
  try {
    const me = await assertPermission("masterData", hotelId ? "edit" : "create");
    const parsed = hotelSchema.safeParse(formObject(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    const city = await City.findById(parsed.data.cityId).lean();
    if (!city) return { error: "Choose a city." };
    const roomTypes = lines(parsed.data.roomTypes);
    if (roomTypes.length === 0) return { error: "Add at least one room type." };
    const photos = photoLinks(parsed.data.images);
    if ("error" in photos) return { error: photos.error };
    const images = photos.urls;
    const data = {
      ...parsed.data,
      destinationId: city.destinationId,
      roomTypes,
      amenities: lines(parsed.data.amenities),
      images,
    };
    if (hotelId) {
      const before = await Hotel.findById(hotelId).lean();
      if (!before) return { error: "Hotel not found." };
      await Hotel.updateOne({ _id: hotelId }, data);
      await logActivity(me, "masterData", "edit", `Updated hotel ${data.name}`, { entityId: hotelId, before, after: data });
    } else {
      const h = await Hotel.create(data);
      newId = String(h._id);
      await logActivity(me, "masterData", "create", `Created hotel ${h.name}`, { entityId: newId, after: data });
    }
  } catch (e) {
    return actionError(e, "This city already has a hotel with that name.");
  }
  revalidateHotel(hotelId ?? undefined);
  if (newId) redirect(`/master-data/hotels/${newId}?created=1`);
  return { ok: true, message: "Saved." };
}

export async function setHotelActive(hotelId: string, active: boolean): Promise<FormState> {
  try {
    const me = await assertPermission("masterData", "edit");
    await dbConnect();
    const h = await Hotel.findByIdAndUpdate(hotelId, { active }).lean();
    if (!h) return { error: "Hotel not found." };
    await logActivity(me, "masterData", active ? "activate" : "deactivate", `${active ? "Activated" : "Deactivated"} hotel ${h.name}`, { entityId: hotelId });
  } catch (e) {
    return actionError(e);
  }
  revalidateHotel(hotelId);
  return { ok: true };
}
