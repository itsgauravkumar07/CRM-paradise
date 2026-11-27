// Shared constants for master data (safe for server and client).

export const DESTINATION_TYPES = [
  { key: "domestic", label: "Domestic" },
  { key: "international", label: "International" },
] as const;
export type DestinationType = (typeof DESTINATION_TYPES)[number]["key"];

export const CURRENCIES = ["INR", "USD", "EUR", "AED", "THB", "IDR", "MYR", "SGD", "MVR", "EGP", "KES"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const HOTEL_CATEGORIES = ["Budget", "Standard", "Deluxe", "Premium", "Luxury", "Houseboat", "Resort", "Camp", "Homestay"] as const;

export const MEAL_PLANS = [
  { key: "EP", label: "EP: room only" },
  { key: "CP", label: "CP: breakfast" },
  { key: "MAP", label: "MAP: breakfast + dinner" },
  { key: "AP", label: "AP: all meals" },
] as const;
export type MealPlan = (typeof MEAL_PLANS)[number]["key"];

export const DEFAULT_ROOM_TYPES = ["Standard Room", "Deluxe Room", "Super Deluxe Room", "Suite"];

/** Dates are stored as UTC midnight; "YYYY-MM-DD" in and out. */
export function parseDay(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return isNaN(d.getTime()) ? null : d;
}
export function dayString(d: Date | string | null | undefined) {
  if (!d) return "";
  return new Date(d).toISOString().slice(0, 10);
}
export function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * 86400000);
}
export function fmtDay(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(d));
}
export function todayUTC() {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
}

export function fmtMoney(v: number | null | undefined, currency: string) {
  if (v === null || v === undefined) return "—";
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(v);
  } catch {
    return `${currency} ${v}`;
  }
}

// ---------------- Cabs

export const ROUTE_KINDS = [
  { key: "transfer", label: "Transfer" },
  { key: "sightseeing", label: "Sightseeing / day trip" },
  { key: "intercity", label: "Intercity" },
] as const;
export type RouteKind = (typeof ROUTE_KINDS)[number]["key"];

// ---------------- Activities, add-ons, day plans (step 2b)

export const ACTIVITY_CATEGORIES = [
  "Sightseeing", "Adventure", "Entry ticket", "Cultural", "Water activity", "Snow activity", "Show / experience", "Other",
] as const;

export const ADDON_KINDS = [
  { key: "visa", label: "Visa" },
  { key: "insurance", label: "Travel insurance" },
  { key: "permit", label: "Permit" },
  { key: "guide", label: "Guide" },
  { key: "other", label: "Other" },
] as const;
export type AddOnKind = (typeof ADDON_KINDS)[number]["key"];

export const DAY_PLAN_CAB = [
  { key: "none", label: "No cab" },
  { key: "day", label: "Full-day cab" },
  { key: "route", label: "Cab on a route" },
] as const;
export type DayPlanCab = (typeof DAY_PLAN_CAB)[number]["key"];
