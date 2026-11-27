// The master-data workbook ("master sheet") the team downloads, fills in and uploads: tabs and their columns.
// Shared by export.ts (writes it) and import.ts (reads it). Columns are found by their HEADER text on import, so the
// team may reorder or hide columns; extra columns are ignored. A "*" in a header = required for NEW rows.
// Prices are not part of master data (they are typed into each quote), so there are no rate tabs.
import { ACTIVITY_CATEGORIES, HOTEL_CATEGORIES } from "@/lib/master";

export type ColKind = "text" | "long" | "number" | "yesno" | "list" | "time";
export type Col = {
  key: string;
  header: string;
  kind: ColKind;
  width: number;
  /** Dropdown: a column of the hidden "Lists" tab (see LISTS). */
  list?: keyof typeof LISTS;
  /** Shown as the header cell's comment in Excel. */
  note?: string;
};
export type SheetSpec = { name: string; cols: Col[]; intro: string };

/** Dropdown values (the Destination list is filled from the database at export). */
export const LISTS = {
  destination: [] as string[],
  hotelCategory: [...HOTEL_CATEGORIES],
  activityCategory: [...ACTIVITY_CATEGORIES],
  yesno: ["Yes", "No"],
};

const photos: Col = { key: "photos", header: "Photo links", kind: "long", width: 40, note: "https:// links, one per line (Alt+Enter) or separated by spaces. Uploaded photos keep their /files/photo/… link. Blank = keep the photos." };
const active: Col = { key: "active", header: "Active", kind: "yesno", width: 9, list: "yesno", note: "No = hidden from new quotes. Blank = Yes for new, unchanged for existing." };
const dest: Col = { key: "destination", header: "Destination *", kind: "list", width: 22, list: "destination" };
const city: Col = { key: "city", header: "City *", kind: "text", width: 16, note: "A city that is not in this destination yet is added." };
const notes: Col = { key: "notes", header: "Internal notes", kind: "long", width: 28, note: "Not shown to clients." };

export const HOTELS: SheetSpec = {
  name: "Hotels",
  intro: "One row per hotel. A hotel is found by Destination + City + Hotel name; change the name in the app, not here (a new name = a new hotel).",
  cols: [
    dest, city,
    { key: "name", header: "Hotel name *", kind: "text", width: 30 },
    { key: "category", header: "Category *", kind: "list", width: 13, list: "hotelCategory" },
    { key: "stars", header: "Stars", kind: "number", width: 7, note: "0 = unrated, up to 7." },
    { key: "roomTypes", header: "Room types *", kind: "long", width: 30, note: "Comma separated, e.g. Deluxe Room, Suite. Listing them replaces the hotel's list." },
    { key: "amenities", header: "Amenities", kind: "long", width: 24, note: "Comma separated." },
    { key: "checkIn", header: "Check-in", kind: "time", width: 10, note: "e.g. 12:00" },
    { key: "checkOut", header: "Check-out", kind: "time", width: 10, note: "e.g. 11:00" },
    { key: "phone", header: "Reservations phone", kind: "text", width: 16 },
    { key: "email", header: "Reservations email", kind: "text", width: 24 },
    { key: "address", header: "Address", kind: "long", width: 30 },
    photos, active, notes,
  ],
};

export const ACTIVITIES: SheetSpec = {
  name: "Activities",
  intro: "One row per activity / sightseeing / ticket. Found by Destination + City + Activity name.",
  cols: [
    dest, city,
    { key: "name", header: "Activity name *", kind: "text", width: 32 },
    { key: "category", header: "Category *", kind: "list", width: 16, list: "activityCategory" },
    { key: "duration", header: "Duration", kind: "text", width: 12, note: "e.g. 2 hours, Half day" },
    { key: "description", header: "Description for clients", kind: "long", width: 40 },
    photos, active, notes,
  ],
};

export const VEHICLES: SheetSpec = {
  name: "Vehicles",
  intro: "Vehicle types your cab suppliers offer, per destination. Found by Destination + Vehicle name.",
  cols: [
    dest,
    { key: "name", header: "Vehicle *", kind: "text", width: 22 },
    { key: "seats", header: "Seats *", kind: "number", width: 8, note: "Passengers, without the driver." },
    { key: "bags", header: "Bags", kind: "number", width: 8 },
    { key: "ac", header: "AC", kind: "yesno", width: 7, list: "yesno" },
    { key: "photo", header: "Photo link", kind: "text", width: 34, note: "One https:// link. Blank = keep." },
    notes, active,
  ],
};

/** In workbook order; import applies them in this order too. */
export const SHEETS = [HOTELS, ACTIVITIES, VEHICLES];
export const README = "How to fill";
export const LISTS_SHEET = "Lists";
/** Cell on the Lists tab holding when the file was downloaded (warns about later changes in the app). */
export const EXPORTED_AT_CELL = "Z1";
