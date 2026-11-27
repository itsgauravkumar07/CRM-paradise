/**
 * Removes the demo data loaded by the seed scripts (run before go-live).
 *
 *   npm run demo:clear            preview: lists what would be removed, changes nothing
 *   npm run demo:clear -- --yes   removes it
 *   add --delete-quotes           also delete ALL itineraries (test quotes made while building the app),
 *                                 with their saved versions and follow-ups
 *
 * Demo = records with `demo: true`, plus destinations / cities from scripts/data/destinations.ts
 * that were seeded before the flag existed (matched by name, only when they have no `demo` field).
 * Anything that real data still uses is KEPT (e.g. a demo hotel used by a real package) and, with --yes,
 * marked `demo: false` so it counts as real from then on. Users, roles and the activity log are never touched.
 *
 * When a seed script starts writing to a new collection, add a step below (children before parents).
 */
import mongoose from "mongoose";
import { DESTINATIONS } from "./data/destinations";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* use real environment */
}

type Doc = { _id: mongoose.Types.ObjectId; name?: string; title?: string; destinationId?: mongoose.Types.ObjectId; demo?: boolean };
type Ref = [collection: string, filter: (id: mongoose.Types.ObjectId) => object, what: string];

async function main() {
  const apply = process.argv.includes("--yes");
  const deleteQuotes = process.argv.includes("--delete-quotes");
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set.");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db!;
  const col = (n: string) => db.collection<Doc>(n);

  const deleting = new Map<string, mongoose.Types.ObjectId[]>();
  const keeping = new Map<string, mongoose.Types.ObjectId[]>();
  const removed: string[] = [];
  const kept: string[] = [];
  const label = (d: Doc) => d.name ?? d.title ?? String(d._id);

  /** Docs matching filter in a collection, ignoring those already planned for deletion. */
  const remaining = (collection: string, filter: object) =>
    col(collection).countDocuments({ ...filter, _id: { $nin: deleting.get(collection) ?? [] } });

  /** Plans deletion of each candidate unless something that stays still references it. */
  async function step(collection: string, what: string, candidates: Doc[], refs: Ref[] = [], showNames = false) {
    const del: Doc[] = [];
    for (const d of candidates) {
      const uses: string[] = [];
      for (const [c, f, w] of refs) {
        const n = await remaining(c, f(d._id));
        if (n) uses.push(`${n} ${w}`);
      }
      if (uses.length) {
        kept.push(`${what} ${label(d)}: used by ${uses.join(", ")}`);
        keeping.set(collection, [...(keeping.get(collection) ?? []), d._id]);
      } else del.push(d);
    }
    deleting.set(collection, del.map((d) => d._id));
    if (del.length) {
      const named = del.every((d) => d.name || d.title);
      const names = named && (showNames || del.length <= 8) ? ` (${del.map(label).join(", ")})` : "";
      const w = what.toLowerCase();
      const plural = del.length === 1 ? w : w.endsWith("y") ? `${w.slice(0, -1)}ies` : `${w}s`;
      removed.push(`${del.length} demo ${plural}${names}`);
    }
  }
  const demo = (collection: string) => col(collection).find({ demo: true }).toArray();

  // ---- Obsolete collections: prices are typed into each quote since 2026-11-26, so ALL old supplier rates and
  // seasons (demo or not) are removed; nothing in the app reads them any more.
  for (const [c, w] of [["hotelrates", "old hotel rate"], ["cabrates", "old cab rate"], ["itemrates", "old activity / add-on rate"], ["seasons", "old season"]]) {
    const docs = await col(c).find({}, { projection: { _id: 1 } }).toArray();
    deleting.set(c, docs.map((d) => d._id));
    if (docs.length) removed.push(`${docs.length} ${w}${docs.length === 1 ? "" : "s"} (no longer used)`);
  }

  // ---- Plan, children before parents
  // Itineraries (quotes) are never demo-flagged. --delete-quotes removes ALL of them (test quotes made while
  // building); otherwise any demo record a quote uses is kept so the quote still opens.
  if (deleteQuotes) {
    const all = await col("itineraries").find({}, { projection: { _id: 1 } }).toArray();
    deleting.set("itineraries", all.map((d) => d._id));
    if (all.length) removed.push(`${all.length} itinerar${all.length === 1 ? "y" : "ies"} (all quotes, --delete-quotes)`);
    for (const [c, w] of [["itineraryversions", "saved quote version"], ["followups", "follow-up"], ["supplierpayments", "supplier payment"], ["clientpayments", "client payment"], ["paymentproofs", "payment screenshot"]]) {
      const docs = await col(c).find({}, { projection: { _id: 1 } }).toArray();
      deleting.set(c, docs.map((d) => d._id));
      if (docs.length) removed.push(`${docs.length} ${w}${docs.length === 1 ? "" : "s"}`);
    }
  }
  // Saved quote versions keep a copy of the quote with ids stored as strings: match both forms.
  const v = (path: string): Ref => ["itineraryversions", (id) => ({ [path]: { $in: [id, String(id)] } }), "quote version(s)"];
  await step("packages", "Package", await demo("packages"), [["itineraries", (id) => ({ packageId: id }), "quote(s)"], v("data.packageId")]);
  await step("dayplans", "Day plan", await demo("dayplans"), [
    ["packages", (id) => ({ "days.dayPlanId": id }), "package(s)"],
    ["itineraries", (id) => ({ "days.dayPlanId": id }), "quote(s)"],
    v("data.days.dayPlanId"),
  ]);
  await step("activities", "Activity", await demo("activities"), [
    ["dayplans", (id) => ({ activityIds: id }), "day plan(s)"],
    ["itineraries", (id) => ({ "days.activityIds": id }), "quote(s)"],
    v("data.days.activityIds"),
  ]);
  await step("addons", "Add-on", await demo("addons"), [
    ["packages", (id) => ({ addOnIds: id }), "package(s)"],
    ["itineraries", (id) => ({ addOnIds: id }), "quote(s)"],
    v("data.addOnIds"),
  ]);
  await step("hotels", "Hotel", await demo("hotels"), [
    ["packages", (id) => ({ "days.stays.hotelId": id }), "package(s)"],
    ["itineraries", (id) => ({ "days.stay.hotelId": id }), "quote(s)"],
    v("data.days.stay.hotelId"),
  ]);
  await step("cabroutes", "Cab route", await demo("cabroutes"), [
    ["dayplans", (id) => ({ cabRouteId: id }), "day plan(s)"],
    ["itineraries", (id) => ({ "days.cabRouteId": id }), "quote(s)"],
    v("data.days.cabRouteId"),
  ]);
  await step("vehicles", "Vehicle", await demo("vehicles"), [
    ["itineraries", (id) => ({ vehicleId: id }), "quote(s)"],
    ["itineraries", (id) => ({ "days.vehicleId": id }), "quote day(s)"],
    v("data.vehicleId"),
    v("data.days.vehicleId"),
  ]);

  const seedDestNames = DESTINATIONS.map((d) => d.name);
  const demoDests = await col("destinations").find({ $or: [{ demo: true }, { name: { $in: seedDestNames }, demo: { $exists: false } }] }).toArray();
  const seedCityKeys = new Set(
    demoDests.flatMap((d) => (DESTINATIONS.find((s) => s.name === d.name)?.cities ?? []).map((c) => `${d._id}|${c.name}`)),
  );
  const demoCities = (
    await col("cities").find({ $or: [{ demo: true }, { destinationId: { $in: demoDests.map((d) => d._id) }, demo: { $exists: false } }] }).toArray()
  ).filter((c) => c.demo === true || seedCityKeys.has(`${c.destinationId}|${c.name}`));
  await step("cities", "City", demoCities, [
    ["hotels", (id) => ({ cityId: id }), "hotel(s)"],
    ["activities", (id) => ({ cityId: id }), "activity(ies)"],
    ["cabroutes", (id) => ({ $or: [{ fromCityId: id }, { toCityId: id }] }), "cab route(s)"],
    ["dayplans", (id) => ({ $or: [{ cityId: id }, { overnightCityId: id }] }), "day plan(s)"],
    ["itineraries", (id) => ({ $or: [{ "days.cityId": id }, { "days.overnightCityId": id }] }), "quote(s)"],
    ["itineraryversions", (id) => ({ $or: [{ "data.days.cityId": { $in: [id, String(id)] } }, { "data.days.overnightCityId": { $in: [id, String(id)] } }] }), "quote version(s)"],
  ]);
  const byDest = (c: string, w: string): Ref => [c, (id) => ({ destinationId: id }), w];
  await step("destinations", "Destination", demoDests, [
    byDest("cities", "city(ies)"), byDest("hotels", "hotel(s)"), byDest("vehicles", "vehicle(s)"),
    byDest("cabroutes", "cab route(s)"), byDest("activities", "activity(ies)"),
    byDest("addons", "add-on(s)"), byDest("dayplans", "day plan(s)"), byDest("packages", "package(s)"),
    byDest("itineraries", "quote(s)"),
  ]);

  // ---- Apply
  if (apply) {
    for (const [c, ids] of deleting) if (ids.length) await col(c).deleteMany({ _id: { $in: ids } });
    for (const [c, ids] of keeping) if (ids.length) await col(c).updateMany({ _id: { $in: ids } }, { $set: { demo: false } });
    // Quote numbers restart at 0001 once all test quotes are gone.
    if (deleteQuotes) await db.collection<{ _id: string }>("counters").deleteMany({ _id: { $regex: "^itinerary-" } });
    await db.collection("activitylogs").insertOne({
      userName: "System (terminal)", module: "masterData", action: "demo-clear", entityId: "",
      summary: `Removed demo data: ${removed.join("; ") || "nothing"}${kept.length ? `. Kept ${kept.length} demo record(s) used by real data.` : ""}`,
      before: null, after: null, at: new Date(),
    });
  }

  // ---- Report
  console.log(apply ? "Removed:" : "PREVIEW (nothing changed). Would remove:");
  console.log(removed.length ? removed.map((r) => `  - ${r}`).join("\n") : "  nothing");
  if (kept.length) {
    console.log(apply ? "\nKept (real data uses them; now marked as real):" : "\nWould keep (real data uses them):");
    console.log(kept.map((k) => `  - ${k}`).join("\n"));
  }
  if (!apply && removed.length) console.log(`\nRun  npm run demo:clear -- --yes${deleteQuotes ? " --delete-quotes" : ""}  to remove it.`);
  if (!deleteQuotes && kept.some((k) => k.includes("quote(s)") || k.includes("quote version(s)")))
    console.log("\nSome demo records are kept because quotes use them. If those are test quotes, add --delete-quotes.");
}

main()
  .catch((e) => {
    console.error("Failed:", e instanceof Error ? e.message.replace(/\/\/[^@]*@/, "//***@") : e);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
