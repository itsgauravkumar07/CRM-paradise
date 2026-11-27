// Itinerary builder shapes. Client-safe.

import type { AddOnOpt, CityOpt, HotelOpt, PackageStructure } from "@/lib/package-shape";
import type { CabMode, DayCab, ItineraryDay, Margin, PriceItem, Room } from "@/lib/pricing-types";

export type ItineraryPayload = {
  title: string;
  client: { name: string; phone: string; email: string };
  packageId: string;
  tierKey: string;
  startDate: string;
  rooms: Room[];
  cabMode: CabMode;
  vehicleId: string;
  vehicleCount: number;
  days: ItineraryDay[];
  addOnIds: string[];
  /** The price, typed in by the salesperson (INR, whole group). Total = what the client pays. */
  priceItems: PriceItem[];
  /** Margin added on top of the price lines (internal). Final price = lines + margin. */
  margin: Margin;
  /** Client-facing text for the PDF (copied from the package, editable per quote) */
  overview: string;
  inclusions: string[];
  exclusions: string[];
  notes: string;
};

export type BuilderDayPlan = {
  id: string; title: string; description: string; cityId: string; overnightCityId: string; cab: DayCab; cabRouteId: string; activityIds: string[]; active: boolean;
};

/**
 * A city typed into a quote (not in master data yet): the builder uses "new:<name>" as its id; saving the quote
 * creates the city in the destination (or reuses one with the same name) and stores the real id.
 */
export const NEW_CITY_PREFIX = "new:";
export const newCityId = (name: string) => `${NEW_CITY_PREFIX}${name.trim().replace(/\s+/g, " ")}`;
export const newCityName = (id: string) => (id.startsWith(NEW_CITY_PREFIX) ? id.slice(NEW_CITY_PREFIX.length) : "");

/** A vehicle typed into a quote: "new:<seats>:<name>" until the quote is saved (then a real Vehicle, like cities). */
export const newVehicleId = (name: string, seats: number) => `${NEW_CITY_PREFIX}${seats}:${name.trim().replace(/\s+/g, " ")}`;
export function newVehicleOf(id: string): { name: string; seats: number } | null {
  const m = /^new:(\d{1,2}):(.+)$/.exec(id);
  if (!m) return null;
  const name = m[2].trim();
  const seats = Number(m[1]);
  return name.length >= 2 && name.length <= 60 && seats >= 1 && seats <= 60 ? { name, seats } : null;
}

/** An add-on typed into a quote: "new:<kind>:<name>" until the quote is saved (then a real AddOn of the destination). */
const ADDON_KIND_KEYS = ["visa", "insurance", "permit", "guide", "other"] as const;
export type TypedAddOnKind = (typeof ADDON_KIND_KEYS)[number];
export const newAddOnId = (kind: TypedAddOnKind, name: string) => `${NEW_CITY_PREFIX}${kind}:${name.trim().replace(/\s+/g, " ")}`;
export function newAddOnOf(id: string): { kind: TypedAddOnKind; name: string } | null {
  const m = /^new:([a-z]+):(.+)$/.exec(id);
  if (!m || !(ADDON_KIND_KEYS as readonly string[]).includes(m[1])) return null;
  const name = m[2].trim();
  return name.length >= 2 && name.length <= 120 ? { kind: m[1] as TypedAddOnKind, name } : null;
}

/** A blank day typed in for this quote (custom trip / "Write my own day"). */
export function customDay(cityId: string, overnightCityId = cityId, stay: ItineraryDay["stay"] = null): ItineraryDay {
  return {
    dayPlanId: "", title: "", description: "", cityId, overnightCityId, cab: "day", cabRouteId: "", vehicleId: "", vehicleCount: 0,
    stay: overnightCityId ? stay : null, activityIds: [], customActivities: [],
  };
}

/** A quote day copied from a saved day plan (editable afterwards without touching the plan). */
export function dayFromPlan(p: BuilderDayPlan, stay: ItineraryDay["stay"] = null): ItineraryDay {
  return {
    dayPlanId: p.id, title: p.title, description: p.description, cityId: p.cityId, overnightCityId: p.overnightCityId,
    cab: p.cab, cabRouteId: p.cabRouteId, vehicleId: "", vehicleCount: 0, stay: p.overnightCityId ? stay : null, activityIds: [...p.activityIds], customActivities: [],
  };
}
/**
 * A cab that seats everyone: keeps the chosen vehicle while it still fits, else the smallest active one that seats
 * all, else several of the biggest. No active vehicles = unchanged.
 */
export function fitVehicleTo<T extends Pick<ItineraryPayload, "rooms" | "vehicleId" | "vehicleCount">>(x: T, vehicles: BuilderOptions["vehicles"]): T {
  const active = vehicles.filter((v) => v.active).sort((a, b) => a.capacity - b.capacity);
  if (!active.length) return x;
  const n = x.rooms.reduce((s, r) => s + r.adults + r.childrenWithBed + r.childrenNoBed, 0);
  const typed = newVehicleOf(x.vehicleId);
  const cur = vehicles.find((v) => v.id === x.vehicleId) ?? (typed ? { capacity: typed.seats } : undefined);
  if (cur && cur.capacity * x.vehicleCount >= n) return x;
  const fit = active.find((v) => v.capacity >= n);
  if (fit) return { ...x, vehicleId: fit.id, vehicleCount: 1 };
  const big = active[active.length - 1];
  return { ...x, vehicleId: big.id, vehicleCount: Math.min(6, Math.ceil(n / Math.max(1, big.capacity))) };
}

type BuilderPackage = BuilderOptions["packages"][number];

/** A package's days for one hotel tier, as quote days (day plans copied, the tier's hotel on each night). */
export function packageDays(pk: BuilderPackage, tierKey: string, plans: Map<string, BuilderDayPlan>): ItineraryDay[] {
  const tier = pk.tiers.find((t) => t.key === tierKey) ?? pk.tiers[0];
  const days: ItineraryDay[] = [];
  for (const d of pk.days) {
    const plan = plans.get(d.dayPlanId);
    if (!plan) continue;
    const s = d.stays.find((st) => st.tierKey === tier?.key);
    days.push(dayFromPlan(plan, s ? { hotelId: s.hotelId, hotelName: "", roomType: s.roomType, mealPlan: s.mealPlan } : null));
  }
  return days;
}

/** Nights of a package (days whose day plan has an overnight city). */
export const packageNights = (pk: BuilderPackage, plans: Map<string, BuilderDayPlan>) =>
  pk.days.filter((d) => plans.get(d.dayPlanId)?.overnightCityId).length;

/** "5N / 6D" for quote days (nights = days with an overnight city). */
export function durationLabel(days: { overnightCityId: string }[]) {
  const n = days.filter((d) => d.overnightCityId).length;
  return days.length ? `${n}N / ${days.length}D` : "No days yet";
}

/** "Fri, 12 Dec" for a YYYY-MM-DD day plus `offset` days ("" when the date is not valid). */
export function tripDayLabel(start: string, offset = 0) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + offset));
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

export type BuilderOptions = {
  cities: CityOpt[];
  dayPlans: BuilderDayPlan[];
  hotels: HotelOpt[];
  activities: { id: string; name: string; cityId: string; active: boolean }[];
  addOns: AddOnOpt[];
  vehicles: { id: string; name: string; capacity: number; active: boolean }[];
  packages: ({ id: string; name: string; description: string; inclusions: string[]; exclusions: string[] } & PackageStructure)[];
  routes: { id: string; name: string }[];
};

export const ITINERARY_STATUSES = ["draft", "quoted", "confirmed", "lost"] as const;
export type ItineraryStatus = (typeof ITINERARY_STATUSES)[number];
export const STATUS_LABEL: Record<ItineraryStatus, string> = { draft: "Draft", quoted: "Quoted", confirmed: "Confirmed", lost: "Lost" };
export const STATUS_TONE = { draft: "gray", quoted: "teal", confirmed: "green", lost: "red" } as const satisfies Record<ItineraryStatus, string>;
/** Confirmed / lost quotes are locked: reopen them (back to quoted) to edit. */
export const isLocked = (s: string) => s === "confirmed" || s === "lost";
/** Statuses whose share link may be open (the client may look at a booked trip again). */
export const SHAREABLE: readonly ItineraryStatus[] = ["quoted", "confirmed"];
export const LOST_REASONS = ["Price too high", "Booked elsewhere", "Trip postponed", "Trip cancelled", "No response", "Other"] as const;
