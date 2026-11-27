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
import { isPhotoLink } from "@/lib/zod-helpers";
import { MAX_DAYS, MAX_TIERS } from "@/lib/package-shape";
import { Package } from "@/models/Package";
import { Destination } from "@/models/Destination";
import { DayPlan } from "@/models/DayPlan";
import { Hotel } from "@/models/Hotel";
import { AddOn } from "@/models/AddOn";

const oid = z.string().refine((v) => mongoose.isValidObjectId(v), "Invalid choice.");
const textLines = (s: string | undefined) => [...new Set((s ?? "").split("\n").map((x) => x.trim()).filter(Boolean))].slice(0, 50);

const structureSchema = z.object({
  tiers: z
    .array(z.object({ key: z.string().regex(/^[a-z0-9]{1,12}$/), name: z.string().trim().min(1, "Every tier needs a name.").max(30) }))
    .min(1, "Add at least one hotel tier, e.g. Standard.")
    .max(MAX_TIERS, `Use at most ${MAX_TIERS} tiers.`),
  days: z
    .array(
      z.object({
        dayPlanId: oid,
        stays: z.array(z.object({ tierKey: z.string(), hotelId: oid, roomType: z.string().min(1), mealPlan: z.enum(["EP", "CP", "MAP", "AP"]) })).max(MAX_TIERS),
      }),
    )
    .min(1, "Add at least one day.")
    .max(MAX_DAYS, `A package can have at most ${MAX_DAYS} days.`),
  addOnIds: z.array(oid).max(50),
});

const infoSchema = z.object({
  name: z.string().min(3, "Enter the package name, e.g. Kashmir Paradise 5N/6D.").max(120),
  description: z.string().max(5000).optional().default(""),
  coverImage: z.union([z.literal(""), z.string().refine(isPhotoLink, "Cover image must be a full https:// link.")]).optional().default(""),
  inclusions: z.string().optional(),
  exclusions: z.string().optional(),
  notes: z.string().max(2000).optional().default(""),
  structure: z.string().min(2, "Package details are missing. Reload the page and try again."),
});

function paths(id?: string) {
  revalidatePath("/packages");
  if (id) revalidatePath(`/packages/${id}`);
}

/** Validates choices against the destination's master data. Returns the clean structure or an error. */
async function cleanStructure(destId: string, raw: unknown) {
  const parsed = structureSchema.safeParse(raw);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const s = parsed.data;
  const names = s.tiers.map((t) => t.name.toLowerCase());
  if (new Set(names).size !== names.length) return { error: "Tier names must be different." };
  if (new Set(s.tiers.map((t) => t.key)).size !== s.tiers.length) return { error: "Tier names must be different." };
  const tierKeys = new Set(s.tiers.map((t) => t.key));

  const planIds = [...new Set(s.days.map((d) => d.dayPlanId))];
  const hotelIds = [...new Set(s.days.flatMap((d) => d.stays.map((x) => x.hotelId)))];
  const [plans, hotels, addOns] = await Promise.all([
    DayPlan.find({ _id: { $in: planIds }, destinationId: destId }).select("title overnightCityId").lean(),
    Hotel.find({ _id: { $in: hotelIds }, destinationId: destId }).select("name cityId roomTypes").lean(),
    AddOn.find({ _id: { $in: s.addOnIds }, destinationId: { $in: [destId, null] } }).select("_id").lean(),
  ]);
  const plan = new Map(plans.map((p) => [String(p._id), p]));
  const hotel = new Map(hotels.map((h) => [String(h._id), h]));
  if (plan.size !== planIds.length) return { error: "Some days use a day plan from another destination, or one that was removed." };
  if (addOns.length !== new Set(s.addOnIds).size) return { error: "Some add-ons are not offered for this destination." };

  const days = [];
  for (const [i, d] of s.days.entries()) {
    const p = plan.get(d.dayPlanId)!;
    const stays: (typeof d.stays)[number][] = [];
    if (p.overnightCityId) {
      for (const st of d.stays) {
        if (!tierKeys.has(st.tierKey)) continue; // tier was removed in the editor
        if (stays.some((x) => x.tierKey === st.tierKey)) return { error: `Day ${i + 1}: one hotel per tier.` };
        const h = hotel.get(st.hotelId);
        if (!h) return { error: `Day ${i + 1}: choose a hotel from this destination.` };
        if (String(h.cityId) !== String(p.overnightCityId)) return { error: `Day ${i + 1}: ${h.name} is not in the overnight city of "${p.title}".` };
        if (!h.roomTypes.includes(st.roomType)) return { error: `Day ${i + 1}: ${h.name} has no "${st.roomType}".` };
        stays.push(st);
      }
    }
    days.push({ dayPlanId: d.dayPlanId, stays });
  }
  return { structure: { tiers: s.tiers, days, addOnIds: [...new Set(s.addOnIds)] } };
}

export async function savePackage(destId: string, packageId: string | null, _: FormState, fd: FormData): Promise<FormState> {
  let newId: string | null = null;
  try {
    const me = await assertPermission("packages", packageId ? "edit" : "create");
    const parsed = infoSchema.safeParse(formObject(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    let raw: unknown;
    try {
      raw = JSON.parse(parsed.data.structure);
    } catch {
      return { error: "Package details are missing. Reload the page and try again." };
    }
    await dbConnect();
    if (!mongoose.isValidObjectId(destId) || !(await Destination.exists({ _id: destId }))) return { error: "Destination not found." };
    const clean = await cleanStructure(destId, raw);
    if ("error" in clean) return { error: clean.error };
    const { structure, ...rest } = parsed.data;
    void structure;
    const data = {
      name: rest.name, description: rest.description, coverImage: rest.coverImage, notes: rest.notes,
      inclusions: textLines(rest.inclusions), exclusions: textLines(rest.exclusions),
      ...clean.structure,
    };
    if (packageId) {
      const before = await Package.findOneAndUpdate({ _id: packageId, destinationId: destId }, data).lean();
      if (!before) return { error: "Package not found." };
      await logActivity(me, "packages", "edit", `Updated package ${data.name}`, { entityId: packageId, before, after: data });
    } else {
      const p = await Package.create({ ...data, destinationId: destId, createdBy: me.id });
      newId = String(p._id);
      await logActivity(me, "packages", "create", `Created package ${p.name}`, { entityId: newId, after: data });
    }
  } catch (e) {
    return actionError(e, "This destination already has a package with that name.");
  }
  paths(packageId ?? undefined);
  if (newId) redirect(`/packages/${newId}?created=1`);
  return { ok: true, message: "Package saved." };
}

export async function setPackageActive(packageId: string, active: boolean): Promise<FormState> {
  try {
    const me = await assertPermission("packages", "edit");
    await dbConnect();
    const p = await Package.findByIdAndUpdate(packageId, { active }).lean();
    if (!p) return { error: "Package not found." };
    await logActivity(me, "packages", active ? "activate" : "deactivate", `${active ? "Activated" : "Deactivated"} package ${p.name}`, { entityId: packageId });
  } catch (e) {
    return actionError(e);
  }
  paths(packageId);
  return { ok: true };
}

/** Copies a package (e.g. to make a 4N version) and opens the copy. */
export async function duplicatePackage(packageId: string): Promise<FormState> {
  let newId = "";
  try {
    const me = await assertPermission("packages", "create");
    await dbConnect();
    const p = await Package.findById(packageId).lean();
    if (!p) return { error: "Package not found." };
    let name = `${p.name} (copy)`;
    for (let i = 2; await Package.exists({ destinationId: p.destinationId, name }); i++) name = `${p.name} (copy ${i})`;
    const copy: Record<string, unknown> = { ...p, name, active: false, createdBy: me.id };
    for (const k of ["_id", "__v", "createdAt", "updatedAt"]) delete copy[k];
    const created = await Package.create(copy);
    newId = String(created._id);
    await logActivity(me, "packages", "create", `Duplicated package ${p.name} as ${name}`, { entityId: newId });
  } catch (e) {
    return actionError(e);
  }
  paths();
  redirect(`/packages/${newId}?copied=1`);
}
