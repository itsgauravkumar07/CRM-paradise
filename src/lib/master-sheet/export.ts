import "server-only";
import ExcelJS from "exceljs";
import mongoose from "mongoose";
import type { CurrentUser } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { dayString } from "@/lib/master";
import { BRAND } from "@/lib/quote-styles";
import { Destination } from "@/models/Destination";
import { City } from "@/models/City";
import { Hotel } from "@/models/Hotel";
import { Activity } from "@/models/Activity";
import { Vehicle } from "@/models/Vehicle";
import { ACTIVITIES, EXPORTED_AT_CELL, HOTELS, LISTS, LISTS_SHEET, README, SHEETS, VEHICLES, type SheetSpec } from "./spec";

type Row = Record<string, unknown>;
const yes = (b: boolean | null | undefined) => (b === false ? "No" : "Yes");
const byText = (...keys: string[]) => (a: Row, b: Row) => {
  for (const k of keys) {
    const c = String(a[k] ?? "").localeCompare(String(b[k] ?? ""));
    if (c) return c;
  }
  return 0;
};

/** The master sheet with the current data. `empty` = headers, dropdowns and instructions only. No prices. */
export async function buildMasterSheet(_me: CurrentUser, opts: { destinationId?: string; empty?: boolean }) {
  await dbConnect();
  const dests = await Destination.find().select("name currency").sort({ name: 1 }).lean();
  const scope = opts.destinationId && mongoose.isValidObjectId(opts.destinationId) ? dests.find((d) => String(d._id) === opts.destinationId) : undefined;
  const destIds = scope ? [scope._id] : dests.map((d) => d._id);
  const destName = new Map(dests.map((d) => [String(d._id), d.name]));
  const data: Record<string, Row[]> = {};

  if (!opts.empty) {
    const cities = await City.find({ destinationId: { $in: destIds } }).select("name").lean();
    const cityName = new Map(cities.map((c) => [String(c._id), c.name]));
    const place = (x: { destinationId: unknown; cityId?: unknown }) => ({ destination: destName.get(String(x.destinationId)) ?? "", city: cityName.get(String(x.cityId)) ?? "" });

    const hotels = await Hotel.find({ destinationId: { $in: destIds } }).lean();
    data[HOTELS.name] = hotels
      .map((h) => ({
        ...place(h), name: h.name, category: h.category, stars: h.stars, roomTypes: h.roomTypes.join(", "), amenities: h.amenities.join(", "),
        checkIn: h.checkIn, checkOut: h.checkOut, phone: h.phone, email: h.email, address: h.address, photos: h.images.join("\n"),
        active: yes(h.active), notes: h.notes,
      }))
      .sort(byText("destination", "city", "name"));

    const activities = await Activity.find({ destinationId: { $in: destIds } }).lean();
    data[ACTIVITIES.name] = activities
      .map((a) => ({
        ...place(a), name: a.name, category: a.category, duration: a.duration, description: a.description,
        photos: a.images.join("\n"), active: yes(a.active), notes: a.notes,
      }))
      .sort(byText("destination", "city", "name"));

    const vehicles = await Vehicle.find({ destinationId: { $in: destIds } }).lean();
    data[VEHICLES.name] = vehicles
      .map((v) => ({ destination: destName.get(String(v.destinationId)) ?? "", name: v.name, seats: v.capacity, bags: v.luggage, ac: yes(v.ac), photo: v.image, notes: v.notes, active: yes(v.active) }))
      .sort(byText("destination", "name"));
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "Paradise Yatra CRM";
  wb.created = new Date();
  const specs = SHEETS;
  writeReadme(wb, specs);
  const lists = { ...LISTS, destination: dests.map((d) => d.name) };
  const listRef = Object.fromEntries(
    Object.entries(lists).map(([k, vals], i) => [k, `${LISTS_SHEET}!$${col(i + 1)}$2:$${col(i + 1)}$${Math.max(vals.length, 1) + 1}`]),
  ) as Record<keyof typeof LISTS, string>;
  for (const spec of specs) writeSheet(wb, spec, data[spec.name] ?? [], listRef);

  const ls = wb.addWorksheet(LISTS_SHEET, { state: "hidden" });
  Object.entries(lists).forEach(([k, vals], i) => {
    ls.getCell(1, i + 1).value = k;
    vals.forEach((v, j) => (ls.getCell(j + 2, i + 1).value = v));
  });
  ls.getCell(EXPORTED_AT_CELL).value = new Date().toISOString();

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  const slug = (scope?.name ?? "all-destinations").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return { buffer, filename: `paradise-master-sheet-${opts.empty ? "blank" : slug}-${dayString(new Date())}.xlsx` };
}

const col = (n: number) => {
  let s = "";
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + BRAND.navy.slice(1) } };
const REQUIRED_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + BRAND.blue.slice(1) } };

function writeSheet(wb: ExcelJS.Workbook, spec: SheetSpec, rows: Row[], listRef: Record<string, string>) {
  const ws = wb.addWorksheet(spec.name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = spec.cols.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  const head = ws.getRow(1);
  head.height = 30;
  spec.cols.forEach((c, i) => {
    const cell = head.getCell(i + 1);
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = c.header.endsWith("*") ? REQUIRED_FILL : HEADER_FILL;
    cell.alignment = { vertical: "middle", wrapText: true };
    if (c.note) cell.note = c.note;
  });
  for (const r of rows) ws.addRow(r);
  const last = Math.max(rows.length + 300, 500);
  spec.cols.forEach((c, i) => {
    const column = ws.getColumn(i + 1);
    if (c.kind === "long") column.alignment = { wrapText: true, vertical: "top" };
    if (c.list)
      for (let r = 2; r <= last; r++)
        ws.getCell(r, i + 1).dataValidation = {
          type: "list", allowBlank: true, formulae: [listRef[c.list]],
          showErrorMessage: c.list !== "destination", errorStyle: "warning", error: "Pick a value from the list.",
        };
  });
  head.alignment = { vertical: "middle", wrapText: true };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: spec.cols.length } };
}

function writeReadme(wb: ExcelJS.Workbook, specs: SheetSpec[]) {
  const ws = wb.addWorksheet(README, { properties: { tabColor: { argb: "FF" + BRAND.gold.slice(1) } } });
  ws.getColumn(1).width = 130;
  const add = (text: string, style: "title" | "head" | "body" = "body") => {
    const r = ws.addRow([text]);
    r.getCell(1).alignment = { wrapText: true, vertical: "top" };
    if (style === "title") r.getCell(1).font = { bold: true, size: 16, color: { argb: "FF" + BRAND.navy.slice(1) } };
    if (style === "head") r.getCell(1).font = { bold: true, size: 12, color: { argb: "FF" + BRAND.blue.slice(1) } };
  };
  add("Paradise Yatra master sheet", "title");
  add(`Downloaded ${dayString(new Date())}. Upload it in the CRM: Master data → Import / export.`);
  add("");
  add("The rules", "head");
  for (const t of [
    "1. Always start from a fresh download, so you don't undo what others changed in the meantime (the upload warns about such rows).",
    "2. Fill the white cells. Blue headers (*) are required for NEW rows. Hover a header for help. Use the dropdowns where there is one.",
    "3. A row updates the record with the same name (and city); a row with a new name adds a record. Nothing is ever deleted: removing a row from the sheet does nothing. To hide a hotel, activity or vehicle, set Active to No.",
    "4. Blank cell on an existing record = leave it as it is.",
    "5. Upload → the CRM checks every row and shows what will be added / changed, and any errors with the row number. Nothing is saved until you press Import.",
    "6. Day plans, packages, routes and add-ons are set up in the app. Prices are not kept here: sales types the price into each quote.",
  ])
    add(t);
  add("");
  add("The tabs", "head");
  for (const s of specs) {
    add(s.name, "head");
    add(s.intro);
  }
}
