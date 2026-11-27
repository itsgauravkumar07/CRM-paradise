// Itinerary shapes + the quote price. Client-safe, no DB.
//
// There is no rate calculation: the salesperson types the price of a quote as a few lines (Hotels 40,000, Cab
// 18,000…). The total of the lines is the final price the client pays (taxes included); the PDF shows only the
// total and the per-person amount, never the lines.

import type { MealPlan } from "@/lib/master";

// ---------------- Itinerary input

/** One room: adults 1–MAX_ADULTS_PER_ROOM, children with (CWB) or without (CNB) their own bed. */
export type Room = { adults: number; childrenWithBed: number; childrenNoBed: number };
/**
 * A night's hotel: a saved hotel (hotelId), or one typed in (hotelId "" + hotelName + hotelCategory; room type free
 * text), which saving the quote adds to the hotel list of that city and replaces by its id.
 */
export type Stay = { hotelId: string; hotelName?: string; hotelCategory?: string; roomType: string; mealPlan: MealPlan };
export type DayCab = "none" | "day" | "route";
/** "trip": one vehicle (vehicleId × vehicleCount) for every cab day. "day": each cab day may pick its own vehicle. */
export type CabMode = "trip" | "day";
/**
 * One day of a quote. Copied from a saved day plan (dayPlanId) when added, then editable for this quote only;
 * dayPlanId "" = a custom day typed into the quote.
 */
export type ItineraryDay = {
  dayPlanId: string;
  title: string;
  description: string;
  cityId: string;
  /** "" = no hotel that night (departure day) */
  overnightCityId: string;
  cab: DayCab;
  cabRouteId: string;
  /** Cab mode "day" only: this day's vehicle ("" = the trip's default vehicle) and how many (0 = default count). */
  vehicleId: string;
  vehicleCount: number;
  stay: Stay | null;
  activityIds: string[];
  /** Activities typed in for this quote (not in master data). */
  customActivities: string[];
};

export const MAX_ROOMS = 10;
export const MAX_ADULTS_PER_ROOM = 8;
export const MAX_CHILDREN_PER_ROOM = 6;

export function paxOf(rooms: Room[]) {
  const adults = rooms.reduce((s, r) => s + r.adults, 0);
  const children = rooms.reduce((s, r) => s + r.childrenWithBed + r.childrenNoBed, 0);
  return { adults, children, total: adults + children };
}

// ---------------- Price (typed in by the salesperson)

/** One price line, INR, for the whole group. Internal: the client sees only the total. */
export type PriceItem = { key: string; label: string; amount: number };
export const MAX_PRICE_LINES = 30;
/** Offered as names for a new line (any text is fine). */
export const PRICE_LINE_SUGGESTIONS = ["Hotels", "Cab / transport", "Activities", "Flights", "Train / bus", "Visa / insurance", "Package price", "Other"];

/**
 * Margin added on top of the price lines (internal: the client sees only the final price).
 * "percent": value % of the lines' subtotal, rounded up to the whole rupee. "amount": value rupees.
 */
export type MarginMode = "percent" | "amount";
export type Margin = { mode: MarginMode; value: number };
export const NO_MARGIN: Margin = { mode: "percent", value: 0 };
export const MAX_MARGIN_PERCENT = 500;

/** Stored margin (any shape, or missing on quotes saved before margins) → Margin. */
export function marginOf(stored: unknown): Margin {
  const m = stored as Partial<Margin> | null | undefined;
  const value = Number(m?.value);
  return { mode: m?.mode === "amount" ? "amount" : "percent", value: Number.isFinite(value) && value > 0 ? value : 0 };
}

/**
 * The price snapshot saved on a quote. `rounded` is the same as `total`: older quotes (priced by the removed rate
 * engine) stored their final price there, so every report reads `pricing.rounded` for both.
 * subtotal = sum of the lines; marginAmount = rupees added on top; total = subtotal + marginAmount.
 */
export type QuotePrice = {
  lines: PriceItem[];
  pax: { adults: number; children: number; total: number };
  subtotal: number;
  margin: Margin;
  marginAmount: number;
  total: number;
  rounded: number;
  perPerson: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function marginAmountOf(subtotal: number, margin: Margin): number {
  const v = Number.isFinite(margin.value) && margin.value > 0 ? margin.value : 0;
  if (!v) return 0;
  return margin.mode === "amount" ? r2(v) : Math.ceil(r2((subtotal * v) / 100));
}

export function priceQuote(lines: PriceItem[], rooms: Room[], margin: Margin = NO_MARGIN): QuotePrice {
  const pax = paxOf(rooms);
  const subtotal = r2(lines.reduce((t, l) => t + (Number.isFinite(l.amount) ? l.amount : 0), 0));
  const marginAmount = marginAmountOf(subtotal, margin);
  const total = r2(subtotal + marginAmount);
  return { lines, pax, subtotal, margin, marginAmount, total, rounded: total, perPerson: pax.total ? r2(total / pax.total) : 0 };
}

/** Final price of a saved snapshot (new or old shape); 0 when there is none. */
export function savedTotal(pricing: unknown): number {
  const p = pricing as { rounded?: number } | null | undefined;
  return typeof p?.rounded === "number" ? p.rounded : 0;
}

/**
 * The price lines to edit for a stored quote. Quotes saved before prices were typed in have no lines: their old
 * final price becomes one "Package price" line, so the client price stays the same until someone changes it.
 */
export function priceItemsOf(stored: unknown, pricing: unknown): PriceItem[] {
  if (Array.isArray(stored) && stored.length) {
    return stored.map((x, i) => {
      const l = x as Partial<PriceItem>;
      return { key: typeof l.key === "string" && l.key ? l.key : `l${i}`, label: String(l.label ?? ""), amount: Number(l.amount ?? 0) };
    });
  }
  const old = savedTotal(pricing);
  return old > 0 ? [{ key: "legacy", label: "Package price", amount: old }] : [];
}
