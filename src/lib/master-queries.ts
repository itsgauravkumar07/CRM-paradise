import "server-only";
import { Destination } from "@/models/Destination";
import { City } from "@/models/City";
import { CabRoute } from "@/models/CabRoute";
import { Activity } from "@/models/Activity";
import type { DestOption } from "@/app/(app)/master-data/hotels/hotel-form";
import type { DayPlanDestOption } from "@/app/(app)/master-data/day-plans/day-plan-form";

/** Active destinations with their cities, for pickers. */
export async function destinationOptions(): Promise<DestOption[]> {
  const [dests, cities] = await Promise.all([
    Destination.find({ active: true }).sort({ type: 1, name: 1 }).select("name").lean(),
    City.find({ active: true }).sort({ name: 1 }).select("name destinationId").lean(),
  ]);
  return dests.map((d) => ({
    id: String(d._id),
    name: d.name,
    cities: cities.filter((c) => String(c.destinationId) === String(d._id)).map((c) => ({ id: String(c._id), name: c.name })),
  }));
}

/** Active destinations with cities, cab routes and activities, for the day plan form. */
export async function dayPlanOptions(): Promise<DayPlanDestOption[]> {
  const [dests, routes, activities] = await Promise.all([
    destinationOptions(),
    CabRoute.find({ active: true }).sort({ name: 1 }).select("name destinationId").lean(),
    Activity.find({ active: true }).sort({ name: 1 }).select("name destinationId cityId duration").lean(),
  ]);
  return dests.map((d) => ({
    ...d,
    routes: routes.filter((r) => String(r.destinationId) === d.id).map((r) => ({ id: String(r._id), name: r.name })),
    activities: activities
      .filter((a) => String(a.destinationId) === d.id)
      .map((a) => ({ id: String(a._id), name: a.name, cityId: String(a.cityId), duration: a.duration ?? "" })),
  }));
}
