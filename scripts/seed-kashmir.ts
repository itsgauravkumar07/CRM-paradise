/**
 * DEMO Kashmir pilot: hotels, activities, airport transfer routes, day plans, an add-on and two packages
 * (no prices: the salesperson types the price of each quote). Everything gets `demo: true`;
 * remove it before go-live with `npm run demo:clear`.
 * Needs the destination and its cities first (npm run seed:destinations). Safe to run again.
 *
 *   npm run seed:kashmir
 */
import mongoose from "mongoose";
import { ACTIVITIES, ADDON, DAY_PLANS, DESTINATION, HOTELS, PACKAGES, ROUTES, DEMO_PHOTOS } from "./data/kashmir-pilot";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* use real environment */
}

type Id = mongoose.Types.ObjectId;

async function main() {
  const now = new Date();

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set.");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db!;
  const dest = await db.collection("destinations").findOne({ name: DESTINATION });
  if (!dest) throw new Error(`"${DESTINATION}" not found. Run npm run seed:destinations first.`);
  const destinationId = dest._id as Id;
  const cityId = new Map<string, Id>();
  for (const c of await db.collection("cities").find({ destinationId }).toArray()) cityId.set(c.name, c._id as Id);
  const city = (n: string) => {
    const id = cityId.get(n);
    if (!id) throw new Error(`City "${n}" is missing in ${DESTINATION}. Run npm run seed:destinations first.`);
    return id;
  };

  const counts: Record<string, number> = {};
  const bump = (k: string) => (counts[k] = (counts[k] ?? 0) + 1);
  /** Insert-if-missing by filter; returns the _id. */
  async function upsert(collection: string, filter: object, doc: object): Promise<Id> {
    const res = await db.collection(collection).findOneAndUpdate(
      filter,
      { $setOnInsert: { ...filter, ...doc, demo: true, createdAt: now, updatedAt: now } },
      { upsert: true, returnDocument: "after", includeResultMetadata: true },
    );
    if (!res.lastErrorObject?.updatedExisting) bump(collection);
    return res.value!._id as Id;
  }
  // ---- Hotels
  const hotelId = new Map<string, Id>();
  for (const h of HOTELS) {
    const id = await upsert("hotels", { cityId: city(h.city), name: h.name }, {
      destinationId, category: h.category, stars: h.stars, address: "", phone: "", email: "", checkIn: "12:00", checkOut: "11:00",
      roomTypes: h.rates.map((r) => r.roomType), amenities: ["Wi-Fi", "Room heater", "Restaurant"], images: [], notes: "Demo hotel", active: true,
    });
    hotelId.set(h.name, id);
  }

  // ---- Activities
  const activityId = new Map<string, Id>();
  for (const a of ACTIVITIES) {
    const id = await upsert("activities", { cityId: city(a.city), name: a.name }, {
      destinationId, category: a.category, duration: a.duration, description: a.description,
      images: [], notes: "Demo activity", active: true,
    });
    activityId.set(a.key, id);
  }

  // ---- Airport transfer routes
  const routeId = new Map<string, Id>();
  for (const r of ROUTES)
    routeId.set(r.key, await upsert("cabroutes", { destinationId, name: r.name }, {
      kind: r.kind, fromCityId: city(r.from), toCityId: city(r.to), km: r.km, hours: r.hours, active: true,
    }));

  // ---- Day plans
  const planId = new Map<string, Id>();
  for (const p of DAY_PLANS)
    planId.set(p.key, await upsert("dayplans", { destinationId, title: p.title }, {
      description: p.description, cityId: city(p.city), overnightCityId: p.overnight ? city(p.overnight) : null, cab: p.cab,
      cabRouteId: p.route ? routeId.get(p.route)! : null, activityIds: p.activities.map((k) => activityId.get(k)!), notes: "", active: true,
    }));

  // ---- Add-on
  const addOnId = await upsert("addons", { destinationId, name: ADDON.name }, {
    kind: ADDON.kind, description: ADDON.description, processingDays: null, documents: [], notes: "", active: true,
  });

  // ---- Packages
  const tiers = [{ key: "std", name: "Standard" }, { key: "dlx", name: "Deluxe" }];
  for (const pk of PACKAGES) {
    const days = pk.days.map((d) => ({
      dayPlanId: planId.get(d.plan)!,
      stays: [
        ...(d.standard ? [{ tierKey: "std", hotelId: hotelId.get(d.standard.hotel)!, roomType: d.standard.roomType, mealPlan: d.standard.mealPlan }] : []),
        ...(d.deluxe ? [{ tierKey: "dlx", hotelId: hotelId.get(d.deluxe.hotel)!, roomType: d.deluxe.roomType, mealPlan: d.deluxe.mealPlan }] : []),
      ],
    }));
    await upsert("packages", { destinationId, name: pk.name }, {
      description: pk.description, coverImage: "", inclusions: pk.inclusions, exclusions: pk.exclusions,
      tiers, days, addOnIds: [addOnId], notes: "Demo package", active: true,
    });
  }

  // ---- Demo photos: only fill empty photo fields on demo records (never overwrite photos someone entered).
  let photos = 0;
  const fill = async (collection: string, filter: object, set: object) => {
    const r = await db.collection(collection).updateOne({ ...filter, demo: true }, { $set: set });
    photos += r.modifiedCount;
  };
  if (!dest.coverImage) await fill("destinations", { _id: destinationId }, { coverImage: DEMO_PHOTOS.destination.cover });
  if (!(dest.images as string[] | undefined)?.length) await fill("destinations", { _id: destinationId }, { images: DEMO_PHOTOS.destination.images });
  for (const [name, urls] of Object.entries(DEMO_PHOTOS.hotels))
    await fill("hotels", { _id: hotelId.get(name), $or: [{ images: { $size: 0 } }, { images: { $exists: false } }] }, { images: urls });
  for (const a of ACTIVITIES)
    if (DEMO_PHOTOS.activities[a.key])
      await fill("activities", { _id: activityId.get(a.key), $or: [{ images: { $size: 0 } }, { images: { $exists: false } }] }, { images: DEMO_PHOTOS.activities[a.key] });
  for (const [name, url] of Object.entries(DEMO_PHOTOS.packages)) await fill("packages", { destinationId, name, coverImage: { $in: ["", null] } }, { coverImage: url });
  if (photos) counts["records given demo photos"] = photos;

  const summary = Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(", ") || "nothing new";
  await db.collection("activitylogs").insertOne({
    userName: "System (terminal)", module: "masterData", action: "seed", entityId: String(destinationId),
    summary: `Loaded demo Kashmir pilot: ${summary}`, before: null, after: null, at: now,
  });
  console.log(`Done. Added: ${summary}.`);
}

main()
  .catch((e) => {
    console.error("Failed:", e instanceof Error ? e.message.replace(/\/\/[^@]*@/, "//***@") : e);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
