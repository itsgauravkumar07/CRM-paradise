import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { escapeRegex, str } from "@/lib/format";
import { packageDuration, packageIssues, type DayPlanOpt, type HotelOpt } from "@/lib/package-shape";
import { toStructure } from "@/lib/packages";
import { Package } from "@/models/Package";
import { Destination } from "@/models/Destination";
import { DayPlan } from "@/models/DayPlan";
import { Hotel } from "@/models/Hotel";
import { City } from "@/models/City";
import { FilterSelect } from "@/components/filter-select";
import { Badge, Button, EmptyState, Input, PageHeader, Table, buttonClass } from "@/components/ui";

export const metadata = { title: "Packages" };

export default async function PackagesPage({ searchParams }: PageProps<"/packages">) {
  const me = await requirePermission("packages");
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const destination = str(sp.destination);
  const status = str(sp.status) || "active";

  await dbConnect();
  const dests = await Destination.find({ active: true }).sort({ type: 1, name: 1 }).select("name").lean();
  const filter: Record<string, unknown> = {};
  if (q) filter.name = new RegExp(escapeRegex(q), "i");
  if (mongoose.isValidObjectId(destination)) filter.destinationId = destination;
  if (status === "active") filter.active = true;
  if (status === "inactive") filter.active = false;
  const packages = await Package.find(filter).sort({ name: 1 }).limit(500).lean();

  // Load just what the duration + readiness checks need.
  const planIds = [...new Set(packages.flatMap((p) => p.days.map((d) => String(d.dayPlanId))))];
  const hotelIds = [...new Set(packages.flatMap((p) => p.days.flatMap((d) => d.stays.map((s) => String(s.hotelId)))))];
  const [plans, hotels, cities] = await Promise.all([
    DayPlan.find({ _id: { $in: planIds } }).select("title cityId overnightCityId cab activityIds active").lean(),
    Hotel.find({ _id: { $in: hotelIds } }).select("name cityId category stars roomTypes active").lean(),
    City.find({ destinationId: { $in: [...new Set(packages.map((p) => p.destinationId))] } }).select("name").lean(),
  ]);
  const planMap = new Map<string, DayPlanOpt>(plans.map((d) => [String(d._id), {
    id: String(d._id), title: d.title, cityId: String(d.cityId), overnightCityId: d.overnightCityId ? String(d.overnightCityId) : "",
    cab: d.cab ?? "day", activities: d.activityIds.length, active: d.active,
  }]));
  const hotelMap = new Map<string, HotelOpt>(hotels.map((h) => [String(h._id), {
    id: String(h._id), name: h.name, cityId: String(h.cityId), category: h.category, stars: h.stars ?? 0, roomTypes: h.roomTypes, active: h.active,
  }]));
  const cityName = new Map(cities.map((c) => [String(c._id), c.name]));
  const destName = new Map(dests.map((d) => [String(d._id), d.name]));

  return (
    <>
      <PageHeader
        title="Packages"
        subtitle="Trip templates. They store choices (days, hotels per tier); prices come from current rates when quoting."
        actions={can(me.role.permissions, "packages", "create") && (
          <Link href={`/packages/new${mongoose.isValidObjectId(destination) ? `?destination=${destination}` : ""}`} className={buttonClass()}>Add package</Link>
        )}
      />
      <form key={[q, destination, status].join("|")} className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Search packages" className="w-full sm:w-56" />
        <FilterSelect name="destination" defaultValue={destination} className="w-auto">
          <option value="">All destinations</option>
          {dests.map((d) => <option key={String(d._id)} value={String(d._id)}>{d.name}</option>)}
        </FilterSelect>
        <FilterSelect name="status" defaultValue={status} className="w-auto">
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </FilterSelect>
        <Button variant="secondary">Filter</Button>
        {(q || destination || status !== "active") && <Link href="/packages" className={buttonClass("ghost")}>Clear</Link>}
      </form>

      {packages.length === 0 ? (
        <EmptyState title="No packages found">Build day plans and hotels first, then combine them into a package.</EmptyState>
      ) : (
        <Table>
          <thead>
            <tr><th>Package</th><th className="hidden md:table-cell">Destination</th><th>Duration</th><th className="hidden lg:table-cell">Route</th><th>Tiers</th><th>Status</th></tr>
          </thead>
          <tbody>
            {packages.map((p) => {
              const s = toStructure(p);
              const dur = packageDuration(s.days, planMap, cityName);
              const issues = packageIssues(s, planMap, hotelMap);
              return (
                <tr key={String(p._id)} className="hover:bg-background/60">
                  <td>
                    <Link href={`/packages/${p._id}`} className="font-medium text-brand hover:underline">{p.name}</Link>
                    {!p.active && <span className="ml-2"><Badge>Inactive</Badge></span>}
                  </td>
                  <td className="hidden text-muted md:table-cell">{destName.get(String(p.destinationId)) ?? "—"}</td>
                  <td className="whitespace-nowrap tabular-nums">{dur.label}</td>
                  <td className="hidden text-xs text-muted lg:table-cell">{dur.route}</td>
                  <td className="text-muted">{p.tiers.map((t) => t.name).join(", ")}</td>
                  <td>{issues.length ? <Badge tone="amber">{issues.length} to fix</Badge> : <Badge tone="green">Ready</Badge>}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </>
  );
}
