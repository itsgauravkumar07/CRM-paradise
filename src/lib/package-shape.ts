// Package structure + completeness checks. Client-safe (used by the editor and the server).

import type { MealPlan } from "@/lib/master";

export const MAX_TIERS = 4;
export const MAX_DAYS = 30;
export const SUGGESTED_TIERS = ["Standard", "Deluxe", "Premium", "Luxury"];

export type PackageTier = { key: string; name: string };
/** One hotel choice for one night in one tier. */
export type PackageStay = { tierKey: string; hotelId: string; roomType: string; mealPlan: MealPlan };
export type PackageDay = { dayPlanId: string; stays: PackageStay[] };
export type PackageStructure = { tiers: PackageTier[]; days: PackageDay[]; addOnIds: string[] };

/** Option shapes the editor and checks need (ids as strings). */
export type DayPlanOpt = {
  id: string; title: string; cityId: string; overnightCityId: string; cab: string; activities: number; active: boolean;
};
export type HotelOpt = { id: string; name: string; cityId: string; category: string; stars: number; roomTypes: string[]; active: boolean };
export type CityOpt = { id: string; name: string };
export type AddOnOpt = { id: string; name: string; kind: string; active: boolean };

/** "5N / 6D" plus nights per city in order, e.g. Srinagar 2N → Gulmarg 1N. */
export function packageDuration(days: PackageDay[], dayPlans: Map<string, DayPlanOpt>, cityName: Map<string, string>) {
  const nights: { cityId: string; n: number }[] = [];
  for (const d of days) {
    const city = dayPlans.get(d.dayPlanId)?.overnightCityId;
    if (!city) continue;
    const last = nights[nights.length - 1];
    if (last?.cityId === city) last.n++;
    else nights.push({ cityId: city, n: 1 });
  }
  const total = nights.reduce((s, x) => s + x.n, 0);
  return {
    nights: total,
    days: days.length,
    label: `${total}N / ${days.length}D`,
    route: nights.map((x) => `${cityName.get(x.cityId) ?? "?"} ${x.n}N`).join(" → "),
  };
}

/**
 * What still stops the package being quoted: missing / inactive day plans, nights without a hotel
 * in some tier, hotels not in the overnight city or no longer offering the room type.
 */
export function packageIssues(p: PackageStructure, dayPlans: Map<string, DayPlanOpt>, hotels: Map<string, HotelOpt>): string[] {
  const issues: string[] = [];
  if (p.tiers.length === 0) issues.push("Add at least one hotel tier (e.g. Standard).");
  if (p.days.length === 0) issues.push("Add the days of the trip.");
  p.days.forEach((d, i) => {
    const n = i + 1;
    const plan = dayPlans.get(d.dayPlanId);
    if (!plan) {
      issues.push(`Day ${n}: the day plan no longer exists.`);
      return;
    }
    if (!plan.active) issues.push(`Day ${n}: day plan "${plan.title}" is inactive.`);
    if (!plan.overnightCityId) return;
    for (const t of p.tiers) {
      const s = d.stays.find((x) => x.tierKey === t.key);
      const h = s && hotels.get(s.hotelId);
      if (!s || !h) issues.push(`Day ${n}: choose a ${t.name} hotel.`);
      else if (h.cityId !== plan.overnightCityId) issues.push(`Day ${n}: ${h.name} is not in the overnight city.`);
      else if (!h.active) issues.push(`Day ${n}: ${h.name} (${t.name}) is inactive.`);
      else if (!h.roomTypes.includes(s.roomType)) issues.push(`Day ${n}: ${h.name} no longer has "${s.roomType}".`);
    }
  });
  return issues;
}
