/**
 * Reset any user's password from the terminal (e.g. a locked-out admin).
 *
 *   npm run reset-admin-password                      → asks for email and new password
 *   npm run reset-admin-password -- you@example.com   → asks for new password only
 *
 * Also unlocks the account, reactivates it, and signs it out everywhere.
 */
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* fall back to real environment variables */
}

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is not set (looked in .env.local and the environment).");
  process.exit(1);
}

/** Piped (non-terminal) input: read every line once, then hand them out in order. */
let pipedLines: string[] | null = null;
async function nextPipedLine() {
  if (!pipedLines) {
    pipedLines = [];
    for await (const line of createInterface({ input: stdin })) pipedLines.push(line);
  }
  return pipedLines.shift() ?? "";
}

/** Reads a line without echoing it (for passwords). */
async function askHidden(question: string): Promise<string> {
  if (!stdin.isTTY) return nextPipedLine();
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  return new Promise((resolve) => {
    let value = "";
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          return resolve(value);
        }
        if (c === "\u0003") process.exit(130); // Ctrl+C
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  await mongoose.connect(uri!, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db!;
  const users = db.collection("users");
  const roles = db.collection("roles");

  let email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!email) {
    const list = await users.find({}, { projection: { name: 1, email: 1, status: 1, roleId: 1 } }).toArray();
    if (list.length === 0) {
      console.log("No users yet. Open the app and complete /setup instead.");
      return;
    }
    const roleNames = new Map((await roles.find().toArray()).map((r) => [String(r._id), r.name as string]));
    console.log("\nUsers:");
    for (const u of list) console.log(`  ${u.email}  (${u.name}, ${roleNames.get(String(u.roleId)) ?? "?"}, ${u.status})`);
    if (stdin.isTTY) {
      const rl = createInterface({ input: stdin, output: stdout });
      email = (await rl.question("\nEmail of the account to reset: ")).trim().toLowerCase();
      rl.close();
    } else {
      email = (await nextPipedLine()).trim().toLowerCase();
    }
  }

  const user = await users.findOne({ email });
  if (!user) {
    console.error(`No user with email ${email}.`);
    process.exitCode = 1;
    return;
  }

  const pw = await askHidden("New password (min 8 characters): ");
  if (pw.length < 8) {
    console.error("Password must be at least 8 characters. Nothing changed.");
    process.exitCode = 1;
    return;
  }
  const confirm = await askHidden("Type it again: ");
  if (confirm !== pw) {
    console.error("Passwords don't match. Nothing changed.");
    process.exitCode = 1;
    return;
  }

  await users.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordHash: await bcrypt.hash(pw, 12),
        mustChangePassword: false,
        failedLogins: 0,
        lockedUntil: null,
        status: "active",
        updatedAt: new Date(),
      },
      $inc: { sessionVersion: 1 },
    },
  );
  await db.collection("activitylogs").insertOne({
    userId: user._id,
    userName: "System (terminal)",
    module: "users",
    action: "reset-password",
    entityId: String(user._id),
    summary: `Password reset from the terminal for ${user.name}`,
    before: null,
    after: null,
    at: new Date(),
  });
  console.log(`\nDone. ${user.name} (${email}) can now sign in with the new password.`);
}

main()
  .catch((e) => {
    console.error("Failed:", e instanceof Error ? e.message.replace(/\/\/[^@]*@/, "//***@") : e);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
