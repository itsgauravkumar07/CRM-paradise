import "server-only";
import ExcelJS from "exceljs";
import mongoose from "mongoose";
import type { CurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { ACTIVITY_CATEGORIES, HOTEL_CATEGORIES } from "@/lib/master";
import { isPhotoSrc } from "@/lib/photos";
import { Destination } from "@/models/Destination";
import { City } from "@/models/City";
import { Hotel } from "@/models/Hotel";
import { Activity } from "@/models/Activity";
import { Vehicle } from "@/models/Vehicle";
import { CellError, list, num, pick, text, time, yesNo } from "./cells";
import { ACTIVITIES, EXPORTED_AT_CELL, HOTELS, LISTS_SHEET, SHEETS, VEHICLES, type SheetSpec } from "./spec";
import { MAX_LISTED_ISSUES, type ImportReport, type SheetCount, type SheetIssue } from "./report";

/**
 * Checks (and with `apply`, imports) an uploaded master sheet. Rules (also on the sheet's "How to fill" tab):
 * - A row updates the record with the same name (hotels / activities: + city; vehicles: per destination); a new name adds
 *   one. Nothing is ever deleted. Blank cells leave an existing record's field as it is. (No prices: those are typed
 *   into each quote.)
 * - Every row is checked first; with any error nothing is written. Permissions are checked up front like the forms:
 *   adding needs masterData:create, changing needs edit.
 * Writes run one by one (no transaction): a failure halfway (e.g. someone saving the same hotel at that moment) leaves
 * the earlier rows saved; uploading the same sheet again finishes the rest.
 */
export async function runMasterSheet(me: CurrentUser, file: { name: string; data: Buffer }, apply: boolean): Promise<ImportReport> {
  const report: ImportReport = { file: file.name, counts: [], errors: [], warnings: [], changes: 0 };
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(file.data as unknown as ArrayBuffer);
  } catch {
    return { ...report, fatal: "This file couldn't be read as an Excel workbook. Save it as .xlsx (Excel Workbook) and try again." };
  }
  const tabs = SHEETS.map((spec) => ({ spec, ws: wb.getWorksheet(spec.name) })).filter((t) => t.ws);
  if (!tabs.length) return { ...report, fatal: `No master-sheet tabs found (${SHEETS.map((s) => s.name).join(", ")}). Download the sheet from this page and fill that.` };
  const exportedAtRaw = wb.getWorksheet(LISTS_SHEET)?.getCell(EXPORTED_AT_CELL).value;
  const exportedAt = typeof exportedAtRaw === "string" && !isNaN(Date.parse(exportedAtRaw)) ? new Date(exportedAtRaw) : null;

  await dbConnect();
  const imp = new Importer(me, report, exportedAt);
  await imp.load();
  for (const { spec, ws } of tabs) {
    const rows = readRows(spec, ws!, report);
    if (!rows.length) continue;
    await imp.sheet(spec, rows);
  }

  report.counts = SHEETS.map((s) => imp.counts.get(s.name)).filter((c): c is SheetCount => !!c && c.rows > 0);
  report.changes = report.counts.reduce((t, c) => t + c.add + c.change, 0);
  const adds = report.counts.reduce((t, c) => t + c.add, 0) + imp.newCities;
  const perms = me.role.permissions;
  if (adds && !can(perms, "masterData", "create")) issue(report.errors, "", 0, "Your role can't add new records; this sheet adds some (marked New). Ask an admin, or upload only changes.");
  if (report.changes - adds > 0 && !can(perms, "masterData", "edit")) issue(report.errors, "", 0, "Your role can't change existing records.");
  trim(report);
  if (!apply || report.errors.length || report.fatal || !report.changes) return report;

  await imp.apply();
  const parts = report.counts.map((c) => `${c.sheet}: ${[c.add && `${c.add} new`, c.change && `${c.change} changed`].filter(Boolean).join(", ")}`).filter((s) => !s.endsWith(": "));
  await logActivity(me, "masterData", "import", `Imported master sheet "${file.name}": ${parts.join("; ")}`, {
    after: { file: file.name, counts: report.counts, newCities: imp.newCities, changes: imp.log.slice(0, 1000) },
  });
  return { ...report, applied: true };
}

// ---------------------------------------------------------------- reading the tabs

type SheetRow = { row: number; get: (key: string) => unknown };
const norm = (h: string) => h.replace(/\*/g, "").trim().toLowerCase().replace(/\s+/g, " ");
const label = (spec: SheetSpec, key: string) => spec.cols.find((c) => c.key === key)!.header.replace(/\s*\*$/, "");

function readRows(spec: SheetSpec, ws: ExcelJS.Worksheet, report: ImportReport): SheetRow[] {
  const colOf = new Map<string, number>();
  ws.getRow(1).eachCell((cell, n) => {
    const h = norm(String(cell.value ?? ""));
    const c = spec.cols.find((x) => norm(x.header) === h);
    if (c && !colOf.has(c.key)) colOf.set(c.key, n);
  });
  const rows: SheetRow[] = [];
  const last = Math.min(ws.rowCount, 10001);
  for (let r = 2; r <= last; r++) {
    const row = ws.getRow(r);
    const get = (key: string) => (colOf.has(key) ? row.getCell(colOf.get(key)!).value : undefined);
    const blank = spec.cols.every((c) => {
      const v = get(c.key);
      return v === null || v === undefined || (typeof v === "string" && !v.trim());
    });
    if (!blank) rows.push({ row: r, get });
  }
  if (ws.rowCount > 10001) issue(report.errors, spec.name, 10002, "Too many rows: at most 10,000 per tab. Split the file.");
  const missing = spec.cols.filter((c) => c.header.endsWith("*") && !colOf.has(c.key));
  if (rows.length && missing.length)
    issue(report.errors, spec.name, 1, `Missing column${missing.length > 1 ? "s" : ""}: ${missing.map((c) => c.header.replace(/\s*\*$/, "")).join(", ")}. Keep the header row as downloaded.`);
  return missing.length ? [] : rows;
}

/** Reads cells of one row, collecting "Column: problem" messages instead of stopping at the first. */
class RowReader {
  errors: string[] = [];
  constructor(private spec: SheetSpec, private r: SheetRow) {}
  read<T>(key: string, fn: (v: unknown) => T | undefined, required = false): T | undefined {
    try {
      const v = fn(this.r.get(key));
      if (required && v === undefined) this.errors.push(`${label(this.spec, key)} is required.`);
      return v;
    } catch (e) {
      if (!(e instanceof CellError)) throw e;
      this.errors.push(`${label(this.spec, key)} ${e.message}.`);
      return undefined;
    }
  }
  fail(message: string) {
    this.errors.push(message);
  }
}

const issue = (to: SheetIssue[], sheet: string, row: number, message: string) => to.push({ sheet, row, message });
function trim(report: ImportReport) {
  for (const k of ["errors", "warnings"] as const)
    if (report[k].length > MAX_LISTED_ISSUES) {
      const more = report[k].length - MAX_LISTED_ISSUES;
      report[k] = [...report[k].slice(0, MAX_LISTED_ISSUES), { sheet: "", row: 0, message: `…and ${more} more.` }];
    }
}

const lc = (s: string) => s.trim().toLowerCase();
const photoList = (v: unknown, max: number) => {
  const s = text(v, 20000);
  if (s === undefined) return undefined;
  const urls = [...new Set(s.split(/\s+/).filter(Boolean))];
  const bad = urls.find((u): boolean => !isPhotoSrc(u));
  if (bad) throw new CellError(`has "${bad.slice(0, 60)}", which is not an https:// link`);
  if (urls.length > max) throw new CellError(`has more than ${max} links`);
  return urls;
};
const email = (v: unknown) => {
  const s = text(v, 120);
  if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new CellError(`"${s}" is not an email address`);
  return s;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Fields of `next` that differ from `cur` (undefined in next = leave as is). */
function diff(cur: Record<string, unknown>, next: Record<string, unknown>) {
  const set: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(next)) if (v !== undefined && !same(cur[k], v)) set[k] = v;
  return set;
}

// ---------------------------------------------------------------- the importer

type Ref = { id: string | null };
type Op = { order: number; run: () => Promise<void> };
type DestDoc = { _id: mongoose.Types.ObjectId; name: string; currency?: string | null };
type Rec = Record<string, unknown> & { _id: mongoose.Types.ObjectId; updatedAt?: Date };
type HotelEntry = { ref: Ref; name: string; doc: Rec | null };

class Importer {
  counts = new Map<string, SheetCount>();
  ops: Op[] = [];
  log: Record<string, unknown>[] = [];
  newCities = 0;
  private dests = new Map<string, DestDoc>();
  private cities = new Map<string, Ref & { name: string }>(); // destId|city
  private hotels = new Map<string, HotelEntry>(); // destId|city|name
  private activities = new Map<string, { ref: Ref; name: string; doc: Rec | null }>();
  private vehicles = new Map<string, { ref: Ref; name: string; doc: Rec | null }>(); // destId|name
  private seen = new Map<string, number>(); // duplicate rows within a tab

  constructor(private me: CurrentUser, private report: ImportReport, private exportedAt: Date | null) {}

  async load() {
    const dests = (await Destination.find().select("name currency").lean()) as unknown as DestDoc[];
    for (const d of dests) this.dests.set(lc(d.name), d);
    const cities = await City.find().select("name destinationId").lean();
    const cityName = new Map(cities.map((c) => [String(c._id), c.name]));
    for (const c of cities) this.cities.set(`${c.destinationId}|${lc(c.name)}`, { id: String(c._id), name: c.name });
    for (const h of (await Hotel.find().lean()) as unknown as Rec[])
      this.hotels.set(`${h.destinationId}|${lc(cityName.get(String(h.cityId)) ?? "")}|${lc(String(h.name))}`, { ref: { id: String(h._id) }, name: String(h.name), doc: h });
    for (const a of (await Activity.find().lean()) as unknown as Rec[])
      this.activities.set(`${a.destinationId}|${lc(cityName.get(String(a.cityId)) ?? "")}|${lc(String(a.name))}`, { ref: { id: String(a._id) }, name: String(a.name), doc: a });
    for (const v of (await Vehicle.find().lean()) as unknown as Rec[])
      this.vehicles.set(`${v.destinationId}|${lc(String(v.name))}`, { ref: { id: String(v._id) }, name: String(v.name), doc: v });
  }

  private count(sheet: string, kind: "add" | "change" | "same" | "row") {
    const c = this.counts.get(sheet) ?? { sheet, rows: 0, add: 0, change: 0, same: 0 };
    if (kind === "row") c.rows++;
    else c[kind]++;
    this.counts.set(sheet, c);
  }
  private err(sheet: string, row: number, msg: string) {
    issue(this.report.errors, sheet, row, msg);
  }
  private warn(sheet: string, row: number, msg: string) {
    issue(this.report.warnings, sheet, row, msg);
  }
  /** Same record twice in one tab → error on the later row. */
  private once(sheet: string, key: string, row: number) {
    const k = `${sheet}|${key}`;
    const first = this.seen.get(k);
    if (first) {
      this.err(sheet, row, `Same as row ${first}. Keep one row per ${sheet === HOTELS.name ? "hotel" : sheet === VEHICLES.name ? "vehicle" : "activity"}.`);
      return false;
    }
    this.seen.set(k, row);
    return true;
  }
  private staleWarning(sheet: string, row: number, doc: Rec | null, what: string) {
    if (this.exportedAt && doc?.updatedAt && new Date(doc.updatedAt) > this.exportedAt)
      this.warn(sheet, row, `${what} was changed in the app after this sheet was downloaded; this row will overwrite those changes.`);
  }

  private dest(r: RowReader) {
    const name = r.read("destination", (v) => text(v, 120), true);
    if (name === undefined) return undefined;
    const d = this.dests.get(lc(name));
    if (!d) r.fail(`Unknown destination "${name}". Pick one from the list (destinations are added in the app).`);
    return d;
  }
  /** City in the destination; a new name plans a new city (warning, once). */
  private city(sheet: string, row: number, d: DestDoc, name: string): Ref & { name: string } {
    const k = `${d._id}|${lc(name)}`;
    const hit = this.cities.get(k);
    if (hit) return hit;
    const ref: Ref & { name: string } = { id: null, name };
    this.cities.set(k, ref);
    this.newCities++;
    this.warn(sheet, row, `New city "${name}" will be added to ${d.name}.`);
    this.ops.push({
      order: 0,
      run: async () => {
        const c = await City.create({ destinationId: d._id, name, codes: "", active: true });
        ref.id = String(c._id);
        this.log.push({ sheet, row, kind: "add", what: "city", name, destination: d.name });
      },
    });
    return ref;
  }

  async sheet(spec: SheetSpec, rows: SheetRow[]) {
    for (const row of rows) {
      this.count(spec.name, "row");
      const r = new RowReader(spec, row);
      if (spec === HOTELS) await this.hotelRow(r, row.row);
      else if (spec === ACTIVITIES) this.activityRow(r, row.row);
      else if (spec === VEHICLES) this.vehicleRow(r, row.row);
      for (const m of r.errors) this.err(spec.name, row.row, m);
    }
  }

  // ---------------- Hotels

  private async hotelRow(r: RowReader, row: number) {
    const S = HOTELS.name;
    const d = this.dest(r);
    const cityName = r.read("city", (v) => text(v, 80), true);
    const name = r.read("name", (v) => text(v, 120), true);
    if (name !== undefined && name.length < 2) r.fail("Hotel name is too short.");
    const v = {
      category: r.read("category", (x) => pick(x, HOTEL_CATEGORIES, "hotel category")),
      stars: r.read("stars", (x) => num(x, { min: 0, max: 7, int: true })),
      roomTypes: r.read("roomTypes", list),
      amenities: r.read("amenities", list),
      checkIn: r.read("checkIn", time),
      checkOut: r.read("checkOut", time),
      phone: r.read("phone", (x) => text(x, 40)),
      email: r.read("email", email),
      address: r.read("address", (x) => text(x, 300)),
      images: r.read("photos", (x) => photoList(x, 20)),
      active: r.read("active", yesNo),
      notes: r.read("notes", (x) => text(x, 2000)),
    };
    if (v.roomTypes?.some((t) => t.length > 60)) r.fail("Room types: each at most 60 characters.");
    if (r.errors.length || !d || !cityName || !name) return;
    const key = `${d._id}|${lc(cityName)}|${lc(name)}`;
    if (!this.once(S, key, row)) return;
    const hit = this.hotels.get(key);
    const city = this.city(S, row, d, cityName);

    if (!hit) {
      if (!v.category) r.fail("Category is required for a new hotel.");
      if (!v.roomTypes?.length) r.fail("Room types are required for a new hotel.");
      if (r.errors.length) return;
      const ref: Ref = { id: null };
      this.hotels.set(key, { ref, name, doc: null });
      this.count(S, "add");
      this.ops.push({
        order: 1,
        run: async () => {
          const doc = {
            name, destinationId: d._id, cityId: city.id, category: v.category, stars: v.stars ?? 3, roomTypes: v.roomTypes,
            amenities: v.amenities ?? [], checkIn: v.checkIn ?? "12:00", checkOut: v.checkOut ?? "11:00", phone: v.phone ?? "",
            email: v.email ?? "", address: v.address ?? "", images: v.images ?? [], active: v.active ?? true, notes: v.notes ?? "",
          };
          const h = new Hotel(doc);
          await h.save();
          ref.id = String(h._id);
          this.log.push({ sheet: S, row, kind: "add", what: "hotel", name, after: doc });
        },
      });
      return;
    }
    const doc = hit.doc!;
    const set = diff(doc, { ...v, name: name !== doc.name ? name : undefined });
    if (!Object.keys(set).length) return this.count(S, "same");
    this.count(S, "change");
    this.staleWarning(S, row, doc, `Hotel ${hit.name}`);
    const before = Object.fromEntries(Object.keys(set).map((k) => [k, doc[k]]));
    this.ops.push({
      order: 1,
      run: async () => {
        await Hotel.updateOne({ _id: doc._id }, { $set: set });
        this.log.push({ sheet: S, row, kind: "change", what: "hotel", name: hit.name, before, after: set });
      },
    });
  }

  // ---------------- Activities

  private activityRow(r: RowReader, row: number) {
    const S = ACTIVITIES.name;
    const d = this.dest(r);
    const cityName = r.read("city", (v) => text(v, 80), true);
    const name = r.read("name", (v) => text(v, 120), true);
    if (name !== undefined && name.length < 2) r.fail("Activity name is too short.");
    const v = {
      category: r.read("category", (x) => pick(x, ACTIVITY_CATEGORIES, "activity category")),
      duration: r.read("duration", (x) => text(x, 60)),
      description: r.read("description", (x) => text(x, 2000)),
      images: r.read("photos", (x) => photoList(x, 20)),
      active: r.read("active", yesNo),
      notes: r.read("notes", (x) => text(x, 2000)),
    };
    if (r.errors.length || !d || !cityName || !name) return;
    const key = `${d._id}|${lc(cityName)}|${lc(name)}`;
    if (!this.once(S, key, row)) return;
    const hit = this.activities.get(key);
    const city = this.city(S, row, d, cityName);
    if (!hit) {
      if (!v.category) return r.fail("Category is required for a new activity.");
      const ref: Ref = { id: null };
      this.activities.set(key, { ref, name, doc: null });
      this.count(S, "add");
      this.ops.push({
        order: 2,
        run: async () => {
          const doc = {
            name, destinationId: d._id, cityId: city.id, category: v.category, duration: v.duration ?? "", description: v.description ?? "",
            images: v.images ?? [], active: v.active ?? true, notes: v.notes ?? "",
          };
          const a = new Activity(doc);
          await a.save();
          ref.id = String(a._id);
          this.log.push({ sheet: S, row, kind: "add", what: "activity", name, after: doc });
        },
      });
      return;
    }
    const doc = hit.doc!;
    const set = diff(doc, { ...v, name: name !== doc.name ? name : undefined });
    if (!Object.keys(set).length) return this.count(S, "same");
    this.count(S, "change");
    this.staleWarning(S, row, doc, `Activity ${hit.name}`);
    const before = Object.fromEntries(Object.keys(set).map((k) => [k, doc[k]]));
    this.ops.push({
      order: 2,
      run: async () => {
        await Activity.updateOne({ _id: doc._id }, { $set: set });
        this.log.push({ sheet: S, row, kind: "change", what: "activity", name: hit.name, before, after: set });
      },
    });
  }

  // ---------------- Vehicles

  private vehicleRow(r: RowReader, row: number) {
    const S = VEHICLES.name;
    const d = this.dest(r);
    const name = r.read("name", (v) => text(v, 60), true);
    const v = {
      capacity: r.read("seats", (x) => num(x, { min: 1, max: 60, int: true })),
      luggage: r.read("bags", (x) => num(x, { min: 0, max: 60, int: true })),
      ac: r.read("ac", yesNo),
      image: r.read("photo", (x) => {
        const s = text(x, 2000);
        if (s && !isPhotoSrc(s)) throw new CellError("must be one https:// link");
        return s;
      }),
      notes: r.read("notes", (x) => text(x, 500)),
      active: r.read("active", yesNo),
    };
    if (r.errors.length || !d || !name) return;
    const key = `${d._id}|${lc(name)}`;
    if (!this.once(S, key, row)) return;
    const hit = this.vehicles.get(key);
    if (!hit) {
      if (v.capacity === undefined) return r.fail("Seats is required for a new vehicle.");
      const ref: Ref = { id: null };
      this.vehicles.set(key, { ref, name, doc: null });
      this.count(S, "add");
      this.ops.push({
        order: 3,
        run: async () => {
          const doc = { name, destinationId: d._id, capacity: v.capacity, luggage: v.luggage ?? null, ac: v.ac ?? true, image: v.image ?? "", notes: v.notes ?? "", active: v.active ?? true };
          const v2 = new Vehicle(doc);
          await v2.save();
          ref.id = String(v2._id);
          this.log.push({ sheet: S, row, kind: "add", what: "vehicle", name, after: doc });
        },
      });
      return;
    }
    const doc = hit.doc!;
    const set = diff(doc, { ...v, name: name !== doc.name ? name : undefined });
    if (!Object.keys(set).length) return this.count(S, "same");
    this.count(S, "change");
    this.staleWarning(S, row, doc, `Vehicle ${hit.name}`);
    const before = Object.fromEntries(Object.keys(set).map((k) => [k, doc[k]]));
    this.ops.push({
      order: 3,
      run: async () => {
        await Vehicle.updateOne({ _id: doc._id }, { $set: set });
        this.log.push({ sheet: S, row, kind: "change", what: "vehicle", name: hit.name, before, after: set });
      },
    });
  }

  async apply() {
    const ops = [...this.ops].sort((a, b) => a.order - b.order);
    for (const op of ops) await op.run();
  }
}
