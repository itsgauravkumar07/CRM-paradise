import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { escapeRegex, str } from "@/lib/format";
import { destinationOptions } from "@/lib/master-queries";
import { DayPlan } from "@/models/DayPlan";
import { CabRoute } from "@/models/CabRoute";
import { FilterSelect } from "@/components/filter-select";
import { Badge, Button, EmptyState, Input, PageHeader, Table, buttonClass } from "@/components/ui";

export const metadata = { title: "Day plans" };

export default async function DayPlansPage({ searchParams }: PageProps<"/master-data/day-plans">) {
  const me = await requirePermission("masterData");
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const destination = str(sp.destination);
  const status = str(sp.status) || "active";

  await dbConnect();
  const dests = await destinationOptions();
  const filter: Record<string, unknown> = {};
  if (q) filter.title = new RegExp(escapeRegex(q), "i");
  if (mongoose.isValidObjectId(destination)) filter.destinationId = destination;
  if (status === "active") filter.active = true;
  if (status === "inactive") filter.active = false;

  const plans = await DayPlan.find(filter).sort({ title: 1 }).limit(500).lean();
  const routeIds = plans.map((p) => p.cabRouteId).filter(Boolean);
  const routes = new Map((await CabRoute.find({ _id: { $in: routeIds } }).select("name").lean()).map((r) => [String(r._id), r.name]));
  const destName = new Map(dests.map((d) => [d.id, d.name]));
  const cityName = new Map(dests.flatMap((d) => d.cities.map((c) => [c.id, c.name] as const)));

  return (
    <>
      <PageHeader
        title="Day plans"
        subtitle="Reusable days for packages and itineraries. They store choices only; prices are typed into each quote."
        actions={can(me.role.permissions, "masterData", "create") && <Link href={`/master-data/day-plans/new${destination ? `?destination=${destination}` : ""}`} className={buttonClass()}>Add day plan</Link>}
      />
      <form key={[q, destination, status].join("|")} className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Search day plans" className="w-full sm:w-56" />
        <FilterSelect name="destination" clears={["city"]} defaultValue={destination} className="w-auto">
          <option value="">All destinations</option>
          {dests.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </FilterSelect>
        <FilterSelect name="status" defaultValue={status} className="w-auto">
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </FilterSelect>
        <Button variant="secondary">Filter</Button>
        {(q || destination || status !== "active") && <Link href="/master-data/day-plans" className={buttonClass("ghost")}>Clear</Link>}
      </form>

      {plans.length === 0 ? (
        <EmptyState title="No day plans found">Write each day once (e.g. Srinagar → Gulmarg day trip) and reuse it in every package.</EmptyState>
      ) : (
        <Table>
          <thead>
            <tr><th>Day plan</th><th className="hidden md:table-cell">Destination</th><th>Route of the day</th><th>Cab</th><th>Activities</th></tr>
          </thead>
          <tbody>
            {plans.map((p) => (
              <tr key={String(p._id)} className="hover:bg-background/60">
                <td>
                  <Link href={`/master-data/day-plans/${p._id}`} className="font-medium text-brand hover:underline">{p.title}</Link>
                  {!p.active && <span className="ml-2"><Badge>Inactive</Badge></span>}
                </td>
                <td className="hidden text-muted md:table-cell">{destName.get(String(p.destinationId)) ?? "—"}</td>
                <td className="text-muted">
                  {cityName.get(String(p.cityId)) ?? "—"} → {p.overnightCityId ? `night in ${cityName.get(String(p.overnightCityId)) ?? "—"}` : "departure"}
                </td>
                <td className="text-muted">{p.cab === "route" ? routes.get(String(p.cabRouteId)) ?? "Route" : p.cab === "day" ? "Full day" : "—"}</td>
                <td className="tabular-nums">{p.activityIds.length}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
