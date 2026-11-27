import "server-only";
import { can } from "@/lib/permissions";
import type { CurrentUser } from "@/lib/auth";
import { dayString, type MealPlan } from "@/lib/master";
import { packageOptions, toStructure } from "@/lib/packages";
import type { BuilderDayPlan, BuilderOptions, ItineraryPayload } from "@/lib/itinerary-shape";
import { marginOf, priceItemsOf, type DayCab } from "@/lib/pricing-types";
import { DayPlan } from "@/models/DayPlan";
import { Activity } from "@/models/Activity";
import { Vehicle } from "@/models/Vehicle";
import { Package } from "@/models/Package";
import { CabRoute } from "@/models/CabRoute";

/**
 * Which itineraries a user may see. Without "edit others", only their own; operations users also see every
 * confirmed trip (read-only: editing still needs canEditItinerary).
 */
export function itineraryScope(me: CurrentUser): Record<string, unknown> {
  if (me.role.flags.editOthers) return {};
  if (can(me.role.permissions, "operations")) return { $or: [{ createdBy: me.id }, { status: "confirmed" }] };
  return { createdBy: me.id };
}
export function canEditItinerary(me: CurrentUser, createdBy: unknown) {
  return can(me.role.permissions, "itineraries", "edit") && (me.role.flags.editOthers || String(createdBy) === me.id);
}

const s = (v: unknown) => (v ? String(v) : "");

export async function builderOptions(destinationId: string): Promise<BuilderOptions> {
  const [base, plans, activities, vehicles, packages, routes] = await Promise.all([
    packageOptions(destinationId),
    DayPlan.find({ destinationId }).sort({ title: 1 }).select("title description cityId overnightCityId cab cabRouteId activityIds active").lean(),
    Activity.find({ destinationId }).sort({ name: 1 }).select("name cityId active").lean(),
    Vehicle.find({ destinationId }).sort({ capacity: 1, name: 1 }).select("name capacity active").lean(),
    Package.find({ destinationId, active: true }).sort({ name: 1 }).lean(),
    CabRoute.find({ destinationId, active: true }).sort({ name: 1 }).select("name").lean(),
  ]);
  return {
    cities: base.cities,
    hotels: base.hotels,
    addOns: base.addOns,
    dayPlans: plans.map((d) => ({
      id: String(d._id), title: d.title, description: d.description ?? "", cityId: String(d.cityId), overnightCityId: s(d.overnightCityId),
      cab: (d.cab ?? "day") as DayCab, cabRouteId: s(d.cabRouteId), activityIds: d.activityIds.map(String), active: d.active,
    })),
    activities: activities.map((a) => ({ id: String(a._id), name: a.name, cityId: String(a.cityId), active: a.active })),
    vehicles: vehicles.map((v) => ({ id: String(v._id), name: v.name, capacity: v.capacity, active: v.active })),
    packages: packages.map((p) => ({
      id: String(p._id), name: p.name, description: p.description ?? "", inclusions: p.inclusions, exclusions: p.exclusions, ...toStructure(p),
    })),
    routes: routes.map((r) => ({ id: String(r._id), name: r.name })),
  };
}

type DayLike = {
  dayPlanId?: unknown; title?: string | null; description?: string | null; cityId?: unknown; overnightCityId?: unknown;
  cab?: string | null; cabRouteId?: unknown; vehicleId?: unknown; vehicleCount?: number | null; stay?: { hotelId?: unknown; hotelName?: string | null; roomType?: string | null; mealPlan?: string | null } | null; activityIds: unknown[];
  customActivities?: string[] | null;
};
type ItineraryDocLike = {
  title?: string | null;
  client?: { name?: string | null; phone?: string | null; email?: string | null } | null;
  packageId?: unknown;
  tierKey?: string | null;
  startDate: Date;
  rooms: { adults?: number | null; childrenWithBed?: number | null; childrenNoBed?: number | null }[];
  cabMode?: string | null;
  vehicleId?: unknown;
  vehicleCount?: number | null;
  days: DayLike[];
  addOnIds: unknown[];
  priceItems?: unknown[] | null;
  margin?: unknown;
  /** Saved price snapshot: quotes from before typed-in prices get their old total as one price line. */
  pricing?: unknown;
  overview?: string | null;
  inclusions?: string[] | null;
  exclusions?: string[] | null;
  notes?: string | null;
};

/**
 * Stored itinerary → builder payload. Days saved before days carried their own text/cities
 * (no title) are filled from their day plan.
 */
export function toPayload(it: ItineraryDocLike, plans: BuilderDayPlan[] = []): ItineraryPayload {
  const plan = new Map(plans.map((p) => [p.id, p]));
  return {
    title: it.title ?? "",
    client: { name: it.client?.name ?? "", phone: it.client?.phone ?? "", email: it.client?.email ?? "" },
    packageId: s(it.packageId),
    tierKey: it.tierKey ?? "",
    startDate: dayString(it.startDate),
    rooms: it.rooms.map((r) => ({ adults: r.adults ?? 2, childrenWithBed: r.childrenWithBed ?? 0, childrenNoBed: r.childrenNoBed ?? 0 })),
    cabMode: it.cabMode === "day" ? "day" : "trip",
    vehicleId: s(it.vehicleId),
    vehicleCount: it.vehicleCount ?? 1,
    days: it.days.map((d) => {
      const p = plan.get(s(d.dayPlanId));
      const legacy = !d.title && p;
      return {
        dayPlanId: s(d.dayPlanId),
        title: legacy ? p.title : d.title ?? "",
        description: legacy ? p.description : d.description ?? "",
        cityId: legacy ? p.cityId : s(d.cityId),
        overnightCityId: legacy ? p.overnightCityId : s(d.overnightCityId),
        cab: (legacy ? p.cab : d.cab ?? "day") as DayCab,
        cabRouteId: legacy ? p.cabRouteId : s(d.cabRouteId),
        vehicleId: s(d.vehicleId),
        vehicleCount: d.vehicleCount ?? 0,
        stay: d.stay?.hotelId || d.stay?.hotelName
          ? { hotelId: s(d.stay.hotelId), hotelName: d.stay.hotelId ? "" : d.stay.hotelName ?? "", roomType: d.stay.roomType ?? "", mealPlan: (d.stay.mealPlan ?? "CP") as MealPlan }
          : null,
        activityIds: d.activityIds.map(String),
        customActivities: d.customActivities ?? [],
      };
    }),
    addOnIds: it.addOnIds.map(String),
    priceItems: priceItemsOf(it.priceItems, it.pricing),
    margin: marginOf(it.margin),
    overview: it.overview ?? "",
    inclusions: it.inclusions ?? [],
    exclusions: it.exclusions ?? [],
    notes: it.notes ?? "",
  };
}
