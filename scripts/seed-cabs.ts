/**
 * Loads the demo vehicles into one destination. Safe to run again: vehicles are matched by name.
 *
 *   npm run seed:cabs -- "Jammu and Kashmir"
 *
 * DEMO DATA: everything created here gets `demo: true`; remove it before go-live with `npm run demo:clear`.
 */
import mongoose from "mongoose";
import { DEMO_VEHICLES } from "./data/cab-rate-card";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* use real environment */
}

async function main() {
  const [destName] = process.argv.slice(2);
  if (!destName) throw new Error('Pass the destination name, e.g. npm run seed:cabs -- "Jammu and Kashmir"');
  const now = new Date();

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set.");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db!;
  const dest = await db.collection("destinations").findOne({ name: destName });
  if (!dest) {
    const names = (await db.collection("destinations").find().project({ name: 1 }).toArray()).map((d) => d.name);
    throw new Error(`No destination named "${destName}". Choose one of: ${names.join(", ")}`);
  }
  const vehicles = db.collection("vehicles");
  await vehicles.createIndex({ destinationId: 1, name: 1 }, { unique: true });

  let added = 0;
  for (const v of DEMO_VEHICLES) {
    const res = await vehicles.findOneAndUpdate(
      { destinationId: dest._id, name: v.name },
      { $setOnInsert: { destinationId: dest._id, name: v.name, capacity: v.capacity, luggage: null, ac: true, notes: "", image: v.image ?? "", active: true, demo: true, createdAt: now, updatedAt: now } },
      { upsert: true, returnDocument: "after", includeResultMetadata: true },
    );
    if (!res.lastErrorObject?.updatedExisting) added++;
    // Demo photo, only on a demo vehicle that has none (never overwrites a photo someone entered).
    if (v.image) await vehicles.updateOne({ _id: res.value!._id, demo: true, image: { $in: ["", null] } }, { $set: { image: v.image } });
  }
  await db.collection("activitylogs").insertOne({
    userName: "System (terminal)", module: "masterData", action: "seed", entityId: String(dest._id),
    summary: `Loaded demo vehicles for ${dest.name}: ${added} added`,
    before: null, after: null, at: now,
  });
  console.log(`Done for ${dest.name}. Added ${added} vehicles.`);
}

main()
  .catch((e) => {
    console.error("Failed:", e instanceof Error ? e.message.replace(/\/\/[^@]*@/, "//***@") : e);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
