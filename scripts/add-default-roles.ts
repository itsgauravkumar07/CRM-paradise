/**
 * Adds any default role (src/lib/permissions.ts DEFAULT_ROLES) that the database doesn't have yet, matched by name.
 * Existing roles are never changed. Default roles are only created on first setup, so run this after a new default
 * role is added to the code (e.g. "Operations").
 *
 *   npm run roles:defaults            → preview
 *   npm run roles:defaults -- --yes   → add the missing roles
 */
import mongoose from "mongoose";
import { DEFAULT_ROLES } from "../src/lib/permissions";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* fall back to real environment variables */
}

const uri = process.env.MONGODB_URI ?? "";
if (!uri) {
  console.error("MONGODB_URI is not set (looked in .env.local and the environment).");
  process.exit(1);
}
const apply = process.argv.includes("--yes");

async function main() {
  await mongoose.connect(uri);
  const roles = mongoose.connection.db!.collection("roles");
  const have = new Set((await roles.find({}, { projection: { name: 1 } }).toArray()).map((r) => String(r.name).toLowerCase()));
  const missing = DEFAULT_ROLES.filter((r) => !have.has(r.name.toLowerCase()));

  if (!missing.length) console.log("Every default role already exists. Nothing to do.");
  else if (!apply) {
    console.log(`Missing default roles: ${missing.map((r) => r.name).join(", ")}`);
    console.log("Run again with -- --yes to add them.");
  } else {
    const now = new Date();
    await roles.insertMany(missing.map((r) => ({ ...r, isSystem: false, createdAt: now, updatedAt: now })));
    await mongoose.connection.db!.collection("activitylogs").insertOne({
      userName: "System", module: "users", action: "create", summary: `Added default roles: ${missing.map((r) => r.name).join(", ")}`,
      entityId: "", before: null, after: null, at: now,
    });
    console.log(`Added: ${missing.map((r) => r.name).join(", ")}. Assign users to them in Admin → Users.`);
  }
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
