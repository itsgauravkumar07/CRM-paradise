"use server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { runMasterSheet } from "@/lib/master-sheet/import";
import type { ImportReport } from "@/lib/master-sheet/report";

const MAX_BYTES = 5 * 1024 * 1024;

async function run(fd: FormData, apply: boolean): Promise<ImportReport> {
  const f = fd.get("file");
  const name = f instanceof File ? f.name.slice(0, 150) : "";
  const fail = (fatal: string): ImportReport => ({ file: name, counts: [], errors: [], warnings: [], changes: 0, fatal });
  const me = await getCurrentUser();
  if (!me) return fail("Your session has expired. Please sign in again.");
  if (!can(me.role.permissions, "masterData", "create") && !can(me.role.permissions, "masterData", "edit"))
    return fail("Your role can't import master data.");
  if (!(f instanceof File) || f.size === 0) return fail("Choose the filled-in master sheet (.xlsx).");
  if (f.size > MAX_BYTES) return fail("The file is larger than 5 MB. Remove photos or extra tabs from it, or split it.");
  if (!/\.xlsx$/i.test(f.name)) return fail("Upload an Excel .xlsx file (in Excel: File → Save as → Excel Workbook).");
  const report = await runMasterSheet(me, { name, data: Buffer.from(await f.arrayBuffer()) }, apply);
  if (report.applied) {
    for (const p of ["/master-data", "/master-data/hotels", "/master-data/activities", "/master-data/cabs"]) revalidatePath(p, "layout");
  }
  return report;
}

/** Checks the sheet and reports what would change. Writes nothing. */
export async function checkMasterSheet(fd: FormData) {
  return run(fd, false);
}

/** Checks again and, when there are no errors, imports. */
export async function importMasterSheet(fd: FormData) {
  return run(fd, true);
}
