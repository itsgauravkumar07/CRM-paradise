import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { escapeRegex, str } from "@/lib/format";
import { ACTIVITY_CATEGORIES } from "@/lib/master";
import { destinationOptions } from "@/lib/master-queries";
import { Activity } from "@/models/Activity";
import { FilterSelect } from "@/components/filter-select";
import { Badge, Button, EmptyState, Input, PageHeader, Table, buttonClass } from "@/components/ui";

export const metadata = { title: "Activities" };

export default async function ActivitiesPage({ searchParams }: PageProps<"/master-data/activities">) {
  const me = await requirePermission("masterData");
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const destination = str(sp.destination);
  const city = str(sp.city);
  const category = str(sp.category);
  const status = str(sp.status) || "active";

  await dbConnect();
  const dests = await destinationOptions();
  const filter: Record<string, unknown> = {};
  if (q) filter.name = new RegExp(escapeRegex(q), "i");
  if (mongoose.isValidObjectId(destination)) filter.destinationId = destination;
  const citiesForFilter = dests.find((d) => d.id === destination)?.cities ?? [];
  // A city from another destination (left over in the URL) is ignored rather than emptying the list.
  if (citiesForFilter.some((c) => c.id === city)) filter.cityId = city;
  if ((ACTIVITY_CATEGORIES as readonly string[]).includes(category)) filter.category = category;
  if (status === "active") filter.active = true;
  if (status === "inactive") filter.active = false;

  const activities = await Activity.find(filter).sort({ name: 1 }).limit(500).lean();
  const destName = new Map(dests.map((d) => [d.id, d.name]));
  const cityName = new Map(dests.flatMap((d) => d.cities.map((c) => [c.id, c.name] as const)));

  return (
    <>
      <PageHeader
        title="Activities"
        subtitle={`${activities.length} activit${activities.length === 1 ? "y" : "ies"}: sightseeing, tickets, rides`}
        actions={can(me.role.permissions, "masterData", "create") && <Link href="/master-data/activities/new" className={buttonClass()}>Add activity</Link>}
      />
      <form key={[q, destination, city, category, status].join("|")} className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Search activities" className="w-full sm:w-56" />
        <FilterSelect name="destination" clears={["city"]} defaultValue={destination} className="w-auto">
          <option value="">All destinations</option>
          {dests.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </FilterSelect>
        {citiesForFilter.length > 0 && (
          <FilterSelect name="city" defaultValue={city} className="w-auto">
            <option value="">All cities</option>
            {citiesForFilter.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </FilterSelect>
        )}
        <FilterSelect name="category" defaultValue={category} className="w-auto">
          <option value="">All categories</option>
          {ACTIVITY_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </FilterSelect>
        <FilterSelect name="status" defaultValue={status} className="w-auto">
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </FilterSelect>
        <Button variant="secondary">Filter</Button>
        {(q || destination || category || status !== "active") && <Link href="/master-data/activities" className={buttonClass("ghost")}>Clear</Link>}
      </form>

      {activities.length === 0 ? (
        <EmptyState title="No activities found">Add sightseeing, entry tickets and rides.</EmptyState>
      ) : (
        <Table>
          <thead>
            <tr><th>Activity</th><th>City</th><th className="hidden md:table-cell">Destination</th><th>Category</th></tr>
          </thead>
          <tbody>
            {activities.map((a) => (
              <tr key={String(a._id)} className="hover:bg-background/60">
                <td>
                  <Link href={`/master-data/activities/${a._id}`} className="font-medium text-brand hover:underline">{a.name}</Link>
                  {a.duration && <span className="ml-2 text-xs text-muted">{a.duration}</span>}
                  {!a.active && <span className="ml-2"><Badge>Inactive</Badge></span>}
                </td>
                <td>{cityName.get(String(a.cityId)) ?? "—"}</td>
                <td className="hidden text-muted md:table-cell">{destName.get(String(a.destinationId)) ?? "—"}</td>
                <td className="text-muted">{a.category}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
