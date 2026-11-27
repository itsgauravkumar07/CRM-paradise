/**
 * DEMO photos only: fills EMPTY photo fields of the demo Kashmir records (destination cover + gallery, hotels, activities,
 * packages, vehicles) with the bundled files in public/demo-photos, so quote PDFs can be previewed with pictures.
 * Never overwrites a photo someone entered, never adds or removes records. Safe to run again.
 * Records loaded before photos existed (seed:kashmir only fills photos for records it creates in the same run) get theirs here.
 *
 *   npm run demo:photos              preview: lists what would get photos, changes nothing
 *   npm run demo:photos -- --yes     fill them
 */
import mongoose from "mongoose";
import { ACTIVITIES, DEMO_PHOTOS, DESTINATION } from "./data/kashmir-pilot";
import { DEMO_VEHICLES } from "./data/cab-rate-card";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* use real environment */
}

const empty = (field: string) => ({ $or: [{ [field]: { $exists: false } }, { [field]: null }, { [field]: "" }, { [field]: { $size: 0 } }] });

async function main() {
  const apply = process.argv.includes("--yes");
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set.");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db!;
  const dest = await db.collection("destinations").findOne({ name: DESTINATION });
  if (!dest) throw new Error(`"${DESTINATION}" not found.`);
  const destinationId = dest._id;

  type Job = { collection: string; label: string; filter: object; set: object };
  const jobs: Job[] = [
    // The destination comes from seed:destinations; older copies have no demo flag, so it is matched by name only.
    { collection: "destinations", label: `${DESTINATION}: cover photo`, filter: { _id: destinationId, ...empty("coverImage") }, set: { coverImage: DEMO_PHOTOS.destination.cover } },
    { collection: "destinations", label: `${DESTINATION}: gallery`, filter: { _id: destinationId, ...empty("images") }, set: { images: DEMO_PHOTOS.destination.images } },
    ...Object.entries(DEMO_PHOTOS.hotels).map(([name, urls]) => ({
      collection: "hotels", label: `Hotel ${name}`, filter: { destinationId, name, demo: true, ...empty("images") }, set: { images: urls },
    })),
    ...ACTIVITIES.filter((a) => DEMO_PHOTOS.activities[a.key]).map((a) => ({
      collection: "activities", label: `Activity ${a.name}`, filter: { destinationId, name: a.name, demo: true, ...empty("images") }, set: { images: DEMO_PHOTOS.activities[a.key] },
    })),
    ...Object.entries(DEMO_PHOTOS.packages).map(([name, url]) => ({
      collection: "packages", label: `Package ${name}`, filter: { destinationId, name, demo: true, ...empty("coverImage") }, set: { coverImage: url },
    })),
    ...DEMO_VEHICLES.filter((v) => v.image).map((v) => ({
      collection: "vehicles", label: `Vehicle ${v.name}`, filter: { destinationId, name: v.name, demo: true, ...empty("image") }, set: { image: v.image },
    })),
  ];

  const todo: Job[] = [];
  for (const j of jobs) if (await db.collection(j.collection).countDocuments(j.filter)) todo.push(j);
  if (!todo.length) {
    console.log("Nothing to do: every demo record already has photos (or none were found).");
    return;
  }
  console.log(`${apply ? "Adding" : "Would add"} demo photos to ${todo.length} record(s):`);
  for (const j of todo) console.log(`  • ${j.label}`);
  if (!apply) {
    console.log("\nPreview only. Run `npm run demo:photos -- --yes` to add them.");
    return;
  }
  let n = 0;
  for (const j of todo) n += (await db.collection(j.collection).updateMany(j.filter, { $set: j.set })).modifiedCount;
  await db.collection("activitylogs").insertOne({
    userName: "System (terminal)", module: "masterData", action: "seed", entityId: String(destinationId),
    summary: `Added demo photos to ${n} demo record(s) (${DESTINATION})`, before: null, after: null, at: new Date(),
  });
  console.log(`Done: ${n} record(s) updated.`);
}

main()
  .catch((e) => {
    console.error("Failed:", e instanceof Error ? e.message.replace(/\/\/[^@]*@/, "//***@") : e);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
