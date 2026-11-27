/**
 * Empties the whole database for a fresh start (go-live / team trial).
 *
 *   npm run db:reset                         preview: lists every collection and how many records it holds
 *   npm run db:reset -- --yes                deletes EVERY record in EVERY collection (users, roles, quotes,
 *                                            master data, photos, payments, settings, activity log …)
 *   add --keep-company                       keeps Settings → Company (logo, contact, bank, terms)
 *
 * Collections and their indexes stay, only the documents go. Afterwards the first visit to the app opens
 * /setup, which creates the default roles and the first admin account.
 */
import mongoose from "mongoose";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* use real environment */
}

async function main() {
  const apply = process.argv.includes("--yes");
  const keepCompany = process.argv.includes("--keep-company");
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set.");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db!;
  console.log(`Database: ${db.databaseName}`);

  const cols = (await db.listCollections({}, { nameOnly: true }).toArray())
    .map((c) => c.name)
    .filter((n) => !n.startsWith("system."))
    .sort();
  let total = 0;
  for (const name of cols) {
    const filter = keepCompany && name === "settings" ? { key: { $ne: "company" } } : {};
    const n = await db.collection(name).countDocuments(filter);
    total += n;
    if (apply && n) await db.collection(name).deleteMany(filter);
    console.log(`${apply ? "deleted" : "would delete"} ${String(n).padStart(6)}  ${name}`);
  }
  if (keepCompany) console.log("Settings → Company is kept.");
  console.log(apply ? `\nDone: ${total} records deleted. Open the app: /setup creates the first admin.` : `\n${total} records. Nothing changed. Add -- --yes to delete.`);
  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await mongoose.disconnect();
  process.exit(1);
});
