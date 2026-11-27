import "server-only";
import { DayPlan } from "@/models/DayPlan";
import { Hotel } from "@/models/Hotel";
import { City } from "@/models/City";
import { AddOn } from "@/models/AddOn";
import type { AddOnOpt, CityOpt, DayPlanOpt, HotelOpt, PackageStructure } from "@/lib/package-shape";
import type { MealPlan } from "@/lib/master";

export type PackageOptions = { cities: CityOpt[]; dayPlans: DayPlanOpt[]; hotels: HotelOpt[]; addOns: AddOnOpt[] };

/** Everything a package in this destination can use (inactive ones too, so existing choices still show). */
export async function packageOptions(destinationId: string): Promise<PackageOptions> {
  const [cities, dayPlans, hotels, addOns] = await Promise.all([
    City.find({ destinationId }).sort({ name: 1 }).select("name").lean(),
    DayPlan.find({ destinationId }).sort({ title: 1 }).select("title cityId overnightCityId cab activityIds active").lean(),
    Hotel.find({ destinationId }).sort({ name: 1 }).select("name cityId category stars roomTypes active").lean(),
    AddOn.find({ destinationId: { $in: [destinationId, null] } }).sort({ kind: 1, name: 1 }).select("name kind active").lean(),
  ]);
  return {
    cities: cities.map((c) => ({ id: String(c._id), name: c.name })),
    dayPlans: dayPlans.map((d) => ({
      id: String(d._id), title: d.title, cityId: String(d.cityId), overnightCityId: d.overnightCityId ? String(d.overnightCityId) : "",
      cab: d.cab ?? "day", activities: d.activityIds.length, active: d.active,
    })),
    hotels: hotels.map((h) => ({
      id: String(h._id), name: h.name, cityId: String(h.cityId), category: h.category, stars: h.stars ?? 0, roomTypes: h.roomTypes, active: h.active,
    })),
    addOns: addOns.map((a) => ({ id: String(a._id), name: a.name, kind: a.kind, active: a.active })),
  };
}

type PackageDocLike = {
  tiers: { key: string; name: string }[];
  days: { dayPlanId: unknown; stays: { tierKey: string; hotelId: unknown; roomType: string; mealPlan: string }[] }[];
  addOnIds: unknown[];
};

export function toStructure(p: PackageDocLike): PackageStructure {
  return {
    tiers: p.tiers.map((t) => ({ key: t.key, name: t.name })),
    days: p.days.map((d) => ({
      dayPlanId: String(d.dayPlanId),
      stays: d.stays.map((s) => ({ tierKey: s.tierKey, hotelId: String(s.hotelId), roomType: s.roomType, mealPlan: s.mealPlan as MealPlan })),
    })),
    addOnIds: p.addOnIds.map(String),
  };
}
