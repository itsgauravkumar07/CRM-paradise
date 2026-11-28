"use server";
import { z } from "zod";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { assertPermission, PermissionError, type CurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { actionError } from "@/lib/action-utils";
import { firstIssue } from "@/lib/form";
import { HOTEL_CATEGORIES, parseDay } from "@/lib/master";
import { MAX_DAYS } from "@/lib/package-shape";
import { MAX_ADULTS_PER_ROOM, MAX_CHILDREN_PER_ROOM, MAX_MARGIN_PERCENT, MAX_PRICE_LINES, MAX_ROOMS, marginOf, priceItemsOf, priceQuote, type QuotePrice } from "@/lib/pricing-types";
import { LOST_REASONS, SHAREABLE, isLocked, newAddOnOf, newCityName, newVehicleOf, type ItineraryPayload, type ItineraryStatus } from "@/lib/itinerary-shape";
import { canEditItinerary, itineraryScope } from "@/lib/itineraries";
import { escapeRegex } from "@/lib/format";
import { Itinerary } from "@/models/Itinerary";
import { isQuoteStyle } from "@/lib/quote-styles";
import { ItineraryVersion } from "@/models/ItineraryVersion";
import { nextSeq } from "@/models/Counter";
import { Destination } from "@/models/Destination";
import { DayPlan } from "@/models/DayPlan";
import { City } from "@/models/City";
import { CabRoute } from "@/models/CabRoute";
import { Hotel } from "@/models/Hotel";
import { Activity } from "@/models/Activity";
import { AddOn } from "@/models/AddOn";
import { Vehicle } from "@/models/Vehicle";
import { Package } from "@/models/Package";

type Result = { ok?: boolean; error?: string; id?: string; pricing?: QuotePrice; payload?: ItineraryPayload };

const isId = (v: string) => mongoose.isValidObjectId(v);
const oid = z.string().refine(isId, "Invalid choice.");
const optionalOid = z.string().refine((v) => v === "" || isId(v), "Invalid choice.");
// A saved city id, or "new:<name>" for a city typed into the quote (created on save).
const isNewCity = (v: string) => { const n = newCityName(v).trim(); return n.length >= 2 && n.length <= 60; };
const cityRef = (msg: string) => z.string().refine((v) => isId(v) || isNewCity(v), msg);
// A saved vehicle id, "" or "new:<seats>:<name>" for a vehicle typed into the quote (created on save).
const vehicleRef = z.string().refine((v) => v === "" || isId(v) || !!newVehicleOf(v), "Type the vehicle name (2–60 characters) and its seats (1–60).");
const count = (max: number) => z.number().int().min(0).max(max);
// Raw textarea lines (may include blank ones while typing): trimmed, blank lines dropped, then at most 50 items.
const textList = z
  .array(z.string().trim().max(300, "Keep each inclusion / exclusion under 300 characters."))
  .max(200)
  .transform((xs) => xs.filter(Boolean))
  .refine((xs) => xs.length <= 50, "At most 50 inclusions / exclusions.");

const payloadSchema = z.object({
  title: z.string().trim().max(120),
  client: z.object({
    name: z.string().trim().min(2, "Enter the client's name."),
    phone: z.string().trim().max(30),
    email: z.union([z.literal(""), z.email("Enter a valid client email or leave it blank.")]),
  }),
  packageId: optionalOid,
  tierKey: z.string().max(12),
  startDate: z.string().refine((s) => !!parseDay(s), "Choose the travel start date."),
  rooms: z
    .array(
      z
        .object({
          adults: z.number().int().min(1, "Each room needs at least 1 adult.").max(MAX_ADULTS_PER_ROOM, `At most ${MAX_ADULTS_PER_ROOM} adults per room.`),
          childrenWithBed: count(MAX_CHILDREN_PER_ROOM),
          childrenNoBed: count(MAX_CHILDREN_PER_ROOM),
        })
        .refine((r) => r.childrenWithBed + r.childrenNoBed <= MAX_CHILDREN_PER_ROOM, `At most ${MAX_CHILDREN_PER_ROOM} children per room.`),
    )
    .min(1, "Add at least one room.")
    .max(MAX_ROOMS, `At most ${MAX_ROOMS} rooms.`),
  cabMode: z.enum(["trip", "day"]).default("trip"),
  vehicleId: vehicleRef,
  vehicleCount: z.number().int().min(1).max(10),
  days: z
    .array(
      z.object({
        dayPlanId: optionalOid,
        title: z.string().trim().min(2, "Every day needs a title.").max(120),
        description: z.string().max(5000),
        cityId: cityRef("Choose (or type) the city each day starts in. City names need 2–60 characters."),
        overnightCityId: z.string().refine((v) => v === "" || isId(v) || isNewCity(v), "Choose (or type) the city for the night. City names need 2–60 characters."),
        cab: z.enum(["none", "day", "route"]),
        cabRouteId: optionalOid,
        vehicleId: vehicleRef.default(""),
        vehicleCount: z.number().int().min(0).max(10).default(0),
        stay: z
          .object({
            hotelId: optionalOid,
            hotelName: z.string().trim().max(120, "Keep hotel names under 120 characters.").default(""),
            hotelCategory: z.enum(HOTEL_CATEGORIES).default("Standard"),
            roomType: z.string().trim().max(80),
            mealPlan: z.enum(["EP", "CP", "MAP", "AP"]),
          })
          .nullable(),
        activityIds: z.array(oid).max(20),
        customActivities: z
          .array(z.string().trim().max(120, "Keep activity names under 120 characters."))
          .max(20, "At most 20 own activities per day.")
          .default([])
          .transform((xs) => [...new Set(xs.filter(Boolean))]),
      }),
    )
    .min(1, "Add at least one day.")
    .max(MAX_DAYS, `At most ${MAX_DAYS} days.`),
  addOnIds: z.array(z.string().refine((v) => isId(v) || !!newAddOnOf(v), "Type the add-on name (2–120 characters).")).max(50),
  priceItems: z
    .array(
      z.object({
        key: z.string().regex(/^[A-Za-z0-9]{1,12}$/),
        label: z.string().trim().min(1, "Give every price line a name, e.g. Hotels.").max(120),
        amount: z
          .number({ error: "Enter an amount on every price line." })
          .min(0, "Amounts can't be negative.")
          .max(100_000_000, "That amount looks too large.")
          .transform((n) => Math.round(n * 100) / 100),
      }),
    )
    .max(MAX_PRICE_LINES, `At most ${MAX_PRICE_LINES} price lines.`),
  margin: z
    .object({
      mode: z.enum(["percent", "amount"]),
      value: z.number({ error: "Enter the margin as a number (or 0)." }).min(0, "The margin can't be negative.").transform((n) => Math.round(n * 100) / 100),
    })
    .refine((m) => (m.mode === "percent" ? m.value <= MAX_MARGIN_PERCENT : m.value <= 100_000_000), {
      error: `That margin looks too large (at most ${MAX_MARGIN_PERCENT}% or ₹10 crore).`,
    })
    .default({ mode: "percent", value: 0 }),
  overview: z.string().max(5000),
  inclusions: textList,
  exclusions: textList,
  notes: z.string().max(3000),
});
type CleanPayload = z.infer<typeof payloadSchema>;

type Added = { cities: string[]; hotels: string[]; vehicles: string[]; addOns: string[] };
const dup = (e: unknown) => !!e && typeof e === "object" && "code" in e && e.code === 11000;
const sameName = (name: string) => ({ $regex: `^${escapeRegex(name)}$`, $options: "i" });

/** Finds a record by name (any case; reactivates it) or creates it; a racing duplicate insert is re-read. */
async function findOrCreate<T extends { _id: unknown; active?: boolean | null }>(
  model: mongoose.Model<never>, scope: Record<string, unknown>, name: string, doc: Record<string, unknown>,
): Promise<{ rec: T; created: boolean }> {
  const find = (n: unknown) => model.findOne({ ...scope, name: n } as never).lean() as unknown as Promise<T | null>;
  let rec = await find(sameName(name));
  if (rec) {
    if (rec.active === false) await model.updateOne({ _id: rec._id } as never, { active: true } as never);
    return { rec, created: false };
  }
  try {
    const made = (await model.create({ ...scope, name, ...doc, active: true } as never)) as unknown as { toObject(): T };
    rec = made.toObject();
    return { rec, created: true };
  } catch (e) {
    if (!dup(e)) throw e;
    rec = await find(name);
    return { rec: rec!, created: false };
  }
}

/**
 * Cities, hotels and vehicles typed into the quote become real master data of this destination (an existing one
 * with the same name is reused, any case, and reactivated), and the quote gets their ids. Cities first (hotels
 * belong to a city). Runs only after every other check passed. Returns the names created.
 */
async function addTypedRecords(destId: string, p: CleanPayload): Promise<Added> {
  const added: Added = { cities: [], hotels: [], vehicles: [], addOns: [] };
  const tidy = (s: string) => s.trim().replace(/\s+/g, " ");
  const cityIds = new Map<string, string>();
  const city = async (v: string) => {
    const name = tidy(newCityName(v));
    if (!name) return v;
    const key = name.toLowerCase();
    if (!cityIds.has(key)) {
      const { rec, created } = await findOrCreate<{ _id: unknown; active?: boolean }>(City as never, { destinationId: destId }, name, { codes: "" });
      if (created) added.cities.push(name);
      cityIds.set(key, String(rec._id));
    }
    return cityIds.get(key)!;
  };
  for (const d of p.days) {
    d.cityId = await city(d.cityId);
    d.overnightCityId = await city(d.overnightCityId);
  }

  for (const d of p.days) {
    const s = d.stay;
    if (!s || s.hotelId || !d.overnightCityId) continue;
    const name = tidy(s.hotelName);
    const { rec, created } = await findOrCreate<{ _id: unknown; active?: boolean; roomTypes?: string[] }>(
      Hotel as never, { cityId: d.overnightCityId }, name,
      { destinationId: destId, category: s.hotelCategory, stars: 0, roomTypes: s.roomType ? [s.roomType] : [], notes: `Added from a quote for ${p.client.name}` },
    );
    if (created) added.hotels.push(name);
    else if (s.roomType && !(rec.roomTypes ?? []).includes(s.roomType)) await Hotel.updateOne({ _id: rec._id }, { $addToSet: { roomTypes: s.roomType } });
    else if (!s.roomType) s.roomType = rec.roomTypes?.[0] ?? "";
    s.hotelId = String(rec._id);
    s.hotelName = "";
  }

  const vehicleIds = new Map<string, string>();
  const vehicle = async (v: string) => {
    const nv = newVehicleOf(v);
    if (!nv) return v;
    const key = nv.name.toLowerCase();
    if (!vehicleIds.has(key)) {
      const { rec, created } = await findOrCreate<{ _id: unknown; active?: boolean }>(Vehicle as never, { destinationId: destId }, nv.name, { capacity: nv.seats, ac: true, notes: "" });
      if (created) added.vehicles.push(`${nv.name} (${nv.seats} seats)`);
      vehicleIds.set(key, String(rec._id));
    }
    return vehicleIds.get(key)!;
  };
  p.vehicleId = await vehicle(p.vehicleId);
  for (const d of p.days) d.vehicleId = await vehicle(d.vehicleId);

  // Add-ons: reuse one with the same name for this destination or for all destinations, else add it here.
  const addOnIds: string[] = [];
  for (const v of p.addOnIds) {
    const na = newAddOnOf(v);
    if (!na) { addOnIds.push(v); continue; }
    const name = tidy(na.name);
    const any = await AddOn.findOne({ destinationId: { $in: [destId, null] }, name: sameName(name) }).select("_id active").lean();
    if (any) {
      if (any.active === false) await AddOn.updateOne({ _id: any._id }, { active: true });
      addOnIds.push(String(any._id));
      continue;
    }
    const { rec, created } = await findOrCreate<{ _id: unknown; active?: boolean }>(AddOn as never, { destinationId: destId }, name, { kind: na.kind, description: "", documents: [], notes: "" });
    if (created) added.addOns.push(name);
    addOnIds.push(String(rec._id));
  }
  p.addOnIds = [...new Set(addOnIds)];
  return added;
}

/** Checks every choice belongs to this destination. */
async function clean(destId: string, raw: unknown): Promise<{ error: string } | { p: CleanPayload; added: Added }> {
  const parsed = payloadSchema.safeParse(raw);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const p = parsed.data;

  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];
  const cityIds = uniq(p.days.flatMap((d) => [d.cityId, d.overnightCityId])).filter(isId);
  const routeIds = uniq(p.days.filter((d) => d.cab === "route").map((d) => d.cabRouteId));
  const planIds = uniq(p.days.map((d) => d.dayPlanId));
  const hotelIds = uniq(p.days.flatMap((d) => (d.stay?.hotelId ? [d.stay.hotelId] : [])));
  const actIds = uniq(p.days.flatMap((d) => d.activityIds));
  // One cab for the whole trip: per-day vehicles are dropped, so they can't come back unnoticed later.
  for (const d of p.days) if (p.cabMode === "trip" || d.cab === "none" || !d.vehicleId) { d.vehicleId = ""; d.vehicleCount = 0; }
  const vehicleIds = uniq([p.vehicleId, ...p.days.map((d) => d.vehicleId)]).filter(isId);
  const [cities, routes, plans, hotels, acts, addOns, vehicles, pkg] = await Promise.all([
    City.countDocuments({ _id: { $in: cityIds }, destinationId: destId }),
    CabRoute.countDocuments({ _id: { $in: routeIds }, destinationId: destId }),
    DayPlan.find({ _id: { $in: planIds }, destinationId: destId }).select("_id").lean(),
    Hotel.find({ _id: { $in: hotelIds }, destinationId: destId }).select("name cityId roomTypes").lean(),
    Activity.countDocuments({ _id: { $in: actIds }, destinationId: destId }),
    AddOn.countDocuments({ _id: { $in: p.addOnIds.filter(isId) }, destinationId: { $in: [destId, null] } }),
    Vehicle.countDocuments({ _id: { $in: vehicleIds }, destinationId: destId }),
    p.packageId ? Package.exists({ _id: p.packageId, destinationId: destId }) : true,
  ]);
  if (cities !== cityIds.length) return { error: "Choose cities from this destination for every day." };
  if (routes !== routeIds.length) return { error: "Choose cab routes from this destination." };
  if (acts !== actIds.length) return { error: "Some activities are not in this destination." };
  if (addOns !== new Set(p.addOnIds.filter(isId)).size) return { error: "Some add-ons are not offered for this destination." };
  if (vehicles !== vehicleIds.length) return { error: "Choose vehicles from this destination." };
  if (!pkg) return { error: "The package is not in this destination." };
  const knownPlans = new Set(plans.map((x) => String(x._id)));
  const hotel = new Map(hotels.map((h) => [String(h._id), h]));
  for (const [i, d] of p.days.entries()) {
    if (d.dayPlanId && !knownPlans.has(d.dayPlanId)) d.dayPlanId = ""; // plan deleted: the day keeps its own copy
    if (d.cab === "route" && !d.cabRouteId) return { error: `Day ${i + 1}: choose the cab route, or a full-day cab.` };
    if (d.cab !== "route") d.cabRouteId = "";
    if (!d.overnightCityId) d.stay = null;
    else if (d.stay && d.stay.hotelId && !isId(d.overnightCityId)) return { error: `Day ${i + 1}: a new city has no saved hotels yet. Choose "Other hotel" and type the name.` };
    else if (d.stay && !d.stay.hotelId) {
      // Hotel typed in for this quote
      if (d.stay.hotelName.length < 2) return { error: `Day ${i + 1}: type the hotel name, or choose a saved hotel.` };
    } else if (d.stay) {
      d.stay.hotelName = "";
      const h = hotel.get(d.stay.hotelId);
      if (!h) return { error: `Day ${i + 1}: choose a hotel from this destination.` };
      if (String(h.cityId) !== d.overnightCityId) return { error: `Day ${i + 1}: ${h.name} is not in that night's city.` };
      if (d.stay.roomType ? !h.roomTypes.includes(d.stay.roomType) : h.roomTypes.length > 0)
        return { error: d.stay.roomType ? `Day ${i + 1}: ${h.name} has no "${d.stay.roomType}".` : `Day ${i + 1}: choose the room type at ${h.name}.` };
    }
    d.activityIds = [...new Set(d.activityIds)];
  }
  p.addOnIds = [...new Set(p.addOnIds)];
  // Only now (everything else is valid) are typed cities / hotels / vehicles added to master data.
  const added = await addTypedRecords(destId, p);
  return { p, added };
}

const orNull = (v: string) => v || null;

/**
 * Keeps a copy of a quote saved as "quoted". The number comes from the versions already stored (not from the
 * itinerary doc), retrying if two saves race for the same number. The quote itself is already saved, so a failure
 * here is logged and never fails the save.
 */
async function recordVersion(itineraryId: string, total: number, data: object, me: CurrentUser) {
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const last = await ItineraryVersion.findOne({ itineraryId }).sort({ n: -1 }).select("n").lean();
      const n = (last?.n ?? 0) + 1;
      try {
        await ItineraryVersion.create({ itineraryId, n, total, data, savedBy: me.id, savedByName: me.name });
      } catch (e) {
        if (e && typeof e === "object" && "code" in e && e.code === 11000) continue;
        throw e;
      }
      // strict: false so this still lands if a dev server cached the model from before `version` existed.
      await Itinerary.updateOne({ _id: itineraryId }, { $max: { version: n } }, { strict: false });
      return;
    }
  } catch (e) {
    console.error("Could not record quote version", itineraryId, e);
  }
}

export async function saveItinerary(destId: string, id: string | null, payload: ItineraryPayload, status: "draft" | "quoted"): Promise<Result> {
  try {
    const me = await assertPermission("itineraries", id ? "edit" : "create");
    if (!isId(destId)) return { error: "Destination not found." };
    await dbConnect();
    let existing = null;
    if (id) {
      existing = isId(id) ? await Itinerary.findById(id).select("createdBy destinationId number status").lean() : null;
      if (!existing || String(existing.destinationId) !== destId) return { error: "Itinerary not found." };
      if (!canEditItinerary(me, existing.createdBy)) throw new PermissionError("You can only edit your own itineraries.");
      if (isLocked(existing.status)) return { error: `This quote is ${existing.status}. Reopen it to make changes.` };
    } else if (!(await Destination.exists({ _id: destId, active: true }))) return { error: "Destination not found." };

    const c = await clean(destId, payload);
    if ("error" in c) return { error: c.error };
    const p = c.p;
    const a = c.added;
    const addedText = [
      a.cities.length && `${a.cities.length === 1 ? "city" : "cities"} ${a.cities.join(", ")}`,
      a.hotels.length && `${a.hotels.length === 1 ? "hotel" : "hotels"} ${a.hotels.join(", ")}`,
      a.vehicles.length && `${a.vehicles.length === 1 ? "vehicle" : "vehicles"} ${a.vehicles.join(", ")}`,
      a.addOns.length && `${a.addOns.length === 1 ? "add-on" : "add-ons"} ${a.addOns.join(", ")}`,
    ].filter(Boolean);
    if (addedText.length)
      await logActivity(me, "masterData", "create", `Added ${addedText.join("; ")} (typed into a quote for ${p.client.name})`, { after: a });
    const result = priceQuote(p.priceItems, p.rooms, p.margin);
    if (status === "quoted" && result.total <= 0) {
      return { error: "Enter the price (at least one line with an amount) before saving the quote. A draft can be saved without a price." };
    }

    const fields = {
      title: p.title, client: p.client, packageId: orNull(p.packageId), tierKey: p.tierKey, startDate: parseDay(p.startDate)!,
      rooms: p.rooms, cabMode: p.cabMode, vehicleId: orNull(p.vehicleId), vehicleCount: p.vehicleCount,
      days: p.days.map((d) => ({
        ...d, dayPlanId: orNull(d.dayPlanId), overnightCityId: orNull(d.overnightCityId), cabRouteId: orNull(d.cabRouteId), vehicleId: orNull(d.vehicleId),
        stay: d.stay ? { ...d.stay, hotelId: orNull(d.stay.hotelId) } : null,
      })),
      addOnIds: p.addOnIds, priceItems: p.priceItems, margin: p.margin, overview: p.overview, inclusions: p.inclusions, exclusions: p.exclusions,
      notes: p.notes, pricing: result, pricedAt: new Date(),
    };
    const data = { ...fields, status, updatedBy: me.id };
    let savedId = id;
    if (id) {
      await Itinerary.updateOne({ _id: id }, data);
      await logActivity(me, "itineraries", "edit", `Saved ${existing!.number} for ${p.client.name} (${status})`, { entityId: id, after: { status, total: result.total } });
    } else {
      const year = new Date().getFullYear();
      const number = `PY-${year}-${String(await nextSeq(`itinerary-${year}`)).padStart(4, "0")}`;
      const it = await Itinerary.create({ ...data, number, destinationId: destId, createdBy: me.id });
      savedId = String(it._id);
      await logActivity(me, "itineraries", "create", `Created ${number} for ${p.client.name} (${status})`, { entityId: savedId, after: { status, total: result.total } });
    }
    // Every "save as quoted" is a version the client may have seen: keep a copy.
    if (status === "quoted") await recordVersion(savedId!, result.total, fields, me);
    revalidatePath("/itineraries");
    revalidatePath(`/itineraries/${savedId}`);
    revalidatePath("/");
    // The quote as saved: typed cities / hotels / vehicles now carry their real ids.
    return { ok: true, id: savedId!, pricing: result, payload: p as unknown as ItineraryPayload };
  } catch (e) {
    return actionError(e) ?? {};
  }
}

/** Turns the client share link on (creating it once) or off. Only quoted itineraries can be shared. */
export async function setShareLink(id: string, enabled: boolean): Promise<{ ok?: boolean; error?: string; token?: string }> {
  try {
    const me = await assertPermission("itineraries", "export");
    await dbConnect();
    const it = isId(id) ? await Itinerary.findById(id).select("createdBy number status shareToken").lean() : null;
    if (!it) return { error: "Itinerary not found." };
    if (!me.role.flags.editOthers && String(it.createdBy) !== me.id) throw new PermissionError("You can only share your own itineraries.");
    if (enabled && !SHAREABLE.includes(it.status as ItineraryStatus)) return { error: "Save it as quoted before sharing it with the client." };
    const token = it.shareToken ?? randomBytes(18).toString("base64url");
    await Itinerary.updateOne({ _id: id }, { shareEnabled: enabled, shareToken: token });
    await logActivity(me, "itineraries", enabled ? "share" : "unshare", `${enabled ? "Shared" : "Stopped sharing"} ${it.number}`, { entityId: id });
    revalidatePath(`/itineraries/${id}`);
    return { ok: true, token };
  } catch (e) {
    return actionError(e) ?? {};
  }
}

type Simple = { ok?: boolean; error?: string; id?: string; message?: string };

const newDestSchema = z.object({
  name: z.string().trim().min(2, "Enter the destination name (2 letters or more).").max(80, "That destination name is too long.")
    .transform((s) => s.replace(/\s+/g, " ")),
  type: z.enum(["domestic", "international"]),
  country: z.string().trim().max(80).default(""),
}).refine((d) => d.type === "domestic" || d.country.length >= 2, { error: "Enter the country of this destination.", path: ["country"] });

/**
 * A destination typed in the new-itinerary wizard (salespeople may start before master data exists): reuses one with
 * the same name (any case; reactivated) or creates it, like typed cities / hotels. Needs only itineraries:create.
 */
export async function addDestinationForQuote(input: { name: string; type: string; country: string }): Promise<Simple & { name?: string }> {
  try {
    const me = await assertPermission("itineraries", "create");
    const parsed = newDestSchema.safeParse(input);
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const d = parsed.data;
    await dbConnect();
    const country = d.type === "domestic" ? "India" : d.country;
    const { rec, created } = await findOrCreate<{ _id: unknown; name: string; active?: boolean | null }>(
      Destination as unknown as mongoose.Model<never>, {}, d.name, { type: d.type, country, currency: "INR" },
    );
    if (created)
      await logActivity(me, "masterData", "create", `Added destination ${rec.name} (typed into a new itinerary)`, { entityId: String(rec._id), after: { name: rec.name, type: d.type, country } });
    return { ok: true, id: String(rec._id), name: rec.name };
  } catch (e) {
    return actionError(e, "A destination with this name already exists.") ?? {};
  }
}

/** Loads an itinerary the user may edit (own, or any with "edit others"). */
async function editable(me: CurrentUser, id: string) {
  const it = isId(id) ? await Itinerary.findById(id).select("createdBy number status client version").lean() : null;
  if (!it) return null;
  if (!canEditItinerary(me, it.createdBy)) throw new PermissionError("You can only change your own itineraries.");
  return it;
}

const outcomeSchema = z.object({ outcome: z.enum(["confirmed", "lost", "quoted"]), reason: z.string().trim().max(200) });

/**
 * Marks a quoted itinerary as confirmed (booked) or lost, or reopens a confirmed / lost one (back to quoted).
 * Lost quotes also switch their share link off.
 */
export async function setOutcome(id: string, outcome: "confirmed" | "lost" | "quoted", reason = ""): Promise<Simple> {
  try {
    const me = await assertPermission("itineraries", "edit");
    const parsed = outcomeSchema.safeParse({ outcome, reason });
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    await dbConnect();
    const it = await editable(me, id);
    if (!it) return { error: "Itinerary not found." };
    const o = parsed.data.outcome;
    const why = parsed.data.reason;
    if (o === "quoted") {
      if (!isLocked(it.status)) return { error: "Only confirmed or lost quotes can be reopened." };
      await Itinerary.updateOne({ _id: id }, { status: "quoted", outcomeAt: null, lostReason: "", updatedBy: me.id });
    } else {
      if (it.status !== "quoted") return { error: "Only a quote saved as quoted (sent to the client) can be marked confirmed or lost." };
      if (o === "lost" && !(LOST_REASONS as readonly string[]).includes(why.split(":")[0])) return { error: "Choose why the quote was lost." };
      await Itinerary.updateOne(
        { _id: id },
        { status: o, outcomeAt: new Date(), lostReason: o === "lost" ? why : "", updatedBy: me.id, ...(o === "lost" && { shareEnabled: false }) },
      );
    }
    const summary = o === "quoted" ? `Reopened ${it.number}` : `Marked ${it.number} for ${it.client?.name ?? ""} as ${o}${o === "lost" ? ` (${why})` : ""}`;
    await logActivity(me, "itineraries", o === "quoted" ? "reopen" : o, summary, { entityId: id, before: { status: it.status }, after: { status: o } });
    revalidatePath(`/itineraries/${id}`);
    revalidatePath("/itineraries");
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return actionError(e) ?? {};
  }
}

/**
 * Copies an earlier version back into the quote as a DRAFT (its price lines too). Confirmed / lost quotes must be
 * reopened first. Versions saved before prices were typed in get their old total as one price line.
 */
export async function restoreVersion(id: string, n: number): Promise<Simple> {
  try {
    const me = await assertPermission("itineraries", "edit");
    await dbConnect();
    const it = await editable(me, id);
    if (!it) return { error: "Itinerary not found." };
    if (isLocked(it.status)) return { error: `This quote is ${it.status}. Reopen it first.` };
    const v = Number.isInteger(n) ? await ItineraryVersion.findOne({ itineraryId: id, n }).lean() : null;
    if (!v) return { error: "That version no longer exists." };
    // Versions saved before cab mode existed have no cabMode: they were "one cab for the whole trip".
    const data = v.data as { priceItems?: unknown[]; margin?: unknown; pricing?: unknown };
    await Itinerary.updateOne(
      { _id: id },
      // Versions saved before margins had none: restore with no margin (the old total is kept as a price line).
      { cabMode: "trip", ...data, priceItems: priceItemsOf(data.priceItems, data.pricing), margin: marginOf(data.margin), status: "draft", updatedBy: me.id },
    );
    await logActivity(me, "itineraries", "restore", `Restored ${it.number} to version ${n} (as draft)`, { entityId: id });
    revalidatePath(`/itineraries/${id}`);
    return { ok: true, message: `Version ${n} restored as a draft. Save it as quoted to send it again.` };
  } catch (e) {
    return actionError(e) ?? {};
  }
}

/** Copies a quote into a new draft owned by the user (new number; no share link, versions or follow-ups). */
export async function duplicateItinerary(id: string): Promise<Simple> {
  try {
    const me = await assertPermission("itineraries", "create");
    await dbConnect();
    const it = isId(id) ? await Itinerary.findOne({ _id: id, ...itineraryScope(me) }).lean() : null;
    if (!it) return { error: "Itinerary not found." };
    const year = new Date().getFullYear();
    const number = `PY-${year}-${String(await nextSeq(`itinerary-${year}`)).padStart(4, "0")}`;
    const copy = await Itinerary.create({
      number, title: it.title ? `${it.title} (copy)` : "", client: it.client, destinationId: it.destinationId, packageId: it.packageId,
      tierKey: it.tierKey, startDate: it.startDate, rooms: it.rooms, cabMode: it.cabMode, vehicleId: it.vehicleId, vehicleCount: it.vehicleCount, days: it.days,
      addOnIds: it.addOnIds, priceItems: priceItemsOf(it.priceItems, it.pricing), margin: marginOf(it.margin),
      overview: it.overview, inclusions: it.inclusions, exclusions: it.exclusions, notes: it.notes, pdfStyle: it.pdfStyle,
      status: "draft", pricing: null, pricedAt: null, createdBy: me.id, updatedBy: me.id,
    });
    const newId = String(copy._id);
    await logActivity(me, "itineraries", "create", `Created ${number} as a copy of ${it.number}`, { entityId: newId });
    revalidatePath("/itineraries");
    return { ok: true, id: newId };
  } catch (e) {
    return actionError(e) ?? {};
  }
}

/** Picks the PDF / share-page design for one quote. Same access as sharing (it changes what the client sees). */
export async function setPdfStyle(id: string, style: string): Promise<Simple> {
  try {
    const me = await assertPermission("itineraries", "export");
    if (!isQuoteStyle(style)) return { error: "Choose one of the PDF styles." };
    await dbConnect();
    const it = isId(id) ? await Itinerary.findById(id).select("createdBy number").lean() : null;
    if (!it) return { error: "Itinerary not found." };
    if (!me.role.flags.editOthers && String(it.createdBy) !== me.id) throw new PermissionError("You can only change your own itineraries.");
    // strict: false: a dev server may hold the model from before pdfStyle existed.
    await Itinerary.updateOne({ _id: id }, { $set: { pdfStyle: style } }, { strict: false });
    await logActivity(me, "itineraries", "pdf-style", `PDF style of ${it.number} set to ${style}`, { entityId: id });
    revalidatePath(`/itineraries/${id}`);
    revalidatePath(`/print/itinerary/${id}`);
    return { ok: true };
  } catch (e) {
    return actionError(e) ?? {};
  }
}
