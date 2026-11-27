/**
 * Adds the website's destinations and their main cities.
 * Safe to run again: existing destinations/cities (matched by name) are left untouched.
 * DEMO DATA: new records get `demo: true`; remove them before go-live with `npm run demo:clear`.
 *
 *   npm run seed:destinations
 */
import mongoose from "mongoose";
import { DESTINATIONS } from "./data/destinations";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* use real environment */
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set.");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db!;
  const dests = db.collection("destinations");
  const cities = db.collection("cities");
  // Same unique indexes the app's models declare (in case the app hasn't created them yet).
  await dests.createIndex({ name: 1 }, { unique: true });
  await cities.createIndex({ destinationId: 1, name: 1 }, { unique: true });

  let newDest = 0;
  let newCity = 0;
  const now = new Date();
  for (const d of DESTINATIONS) {
    const res = await dests.findOneAndUpdate(
      { name: d.name },
      {
        $setOnInsert: {
          name: d.name, type: d.type, country: d.country, currency: d.currency,
          description: "", coverImage: "", active: true, demo: true, createdAt: now, updatedAt: now,
        },
      },
      { upsert: true, returnDocument: "after", includeResultMetadata: true },
    );
    if (!res.lastErrorObject?.updatedExisting) newDest++;
    const destId = res.value!._id;
    for (const c of d.cities) {
      const r = await cities.updateOne(
        { destinationId: destId, name: c.name },
        { $setOnInsert: { destinationId: destId, name: c.name, codes: c.codes ?? "", active: true, demo: true, createdAt: now, updatedAt: now } },
        { upsert: true },
      );
      if (r.upsertedCount) newCity++;
    }
  }
  await db.collection("activitylogs").insertOne({
    userName: "System (terminal)", module: "masterData", action: "seed", entityId: "",
    summary: `Seeded destinations from website: ${newDest} destinations and ${newCity} cities added`,
    before: null, after: null, at: now,
  });
  console.log(`Done. Added ${newDest} destinations and ${newCity} cities (${DESTINATIONS.length} destinations in the list).`);
}

main()
  .catch((e) => {
    console.error("Failed:", e instanceof Error ? e.message.replace(/\/\/[^@]*@/, "//***@") : e);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
