import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { escapeRegex, str } from "@/lib/format";
import { HOTEL_CATEGORIES } from "@/lib/master";
import { destinationOptions } from "@/lib/master-queries";
import { Hotel } from "@/models/Hotel";
import { FilterSelect } from "@/components/filter-select";
import { Badge, Button, EmptyState, Input, PageHeader, Table, buttonClass } from "@/components/ui";

export const metadata = { title: "Hotels" };

export default async function HotelsPage({ searchParams }: PageProps<"/master-data/hotels">) {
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
  if ((HOTEL_CATEGORIES as readonly string[]).includes(category)) filter.category = category;
  if (status === "active") filter.active = true;
  if (status === "inactive") filter.active = false;

  const [hotels, perDest] = await Promise.all([
    Hotel.find(filter).sort({ name: 1 }).limit(500).lean(),
    Hotel.aggregate<{ _id: mongoose.Types.ObjectId; n: number }>([
      ...(status === "all" ? [] : [{ $match: { active: status === "active" } }]),
      { $group: { _id: "$destinationId", n: { $sum: 1 } } },
    ]),
  ]);
  const hotelCount = new Map(perDest.map((x) => [String(x._id), x.n]));
  const destName = new Map(dests.map((d) => [d.id, d.name]));
  const cityName = new Map(dests.flatMap((d) => d.cities.map((c) => [c.id, c.name] as const)));

  return (
    <>
      <PageHeader
        title="Hotels"
        subtitle={`${hotels.length} hotel${hotels.length === 1 ? "" : "s"}`}
        actions={can(me.role.permissions, "masterData", "create") && <Link href="/master-data/hotels/new" className={buttonClass()}>Add hotel</Link>}
      />
      <form key={[q, destination, city, category, status].join("|")} className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Search hotels" className="w-full sm:w-56" />
        <FilterSelect name="destination" clears={["city"]} defaultValue={destination} className="w-auto">
          <option value="">All destinations</option>
          {dests.map((d) => <option key={d.id} value={d.id}>{`${d.name} (${hotelCount.get(d.id) ?? 0})`}</option>)}
        </FilterSelect>
        {citiesForFilter.length > 0 && (
          <FilterSelect name="city" defaultValue={city} className="w-auto">
            <option value="">All cities</option>
            {citiesForFilter.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </FilterSelect>
        )}
        <FilterSelect name="category" defaultValue={category} className="w-auto">
          <option value="">All categories</option>
          {HOTEL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </FilterSelect>
        <FilterSelect name="status" defaultValue={status} className="w-auto">
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </FilterSelect>
        <Button variant="secondary">Filter</Button>
        {(q || destination || city || category || status !== "active") && <Link href="/master-data/hotels" className={buttonClass("ghost")}>Clear</Link>}
      </form>

      {hotels.length === 0 ? (
        <EmptyState title="No hotels yet">Add your first hotel.</EmptyState>
      ) : (
        <Table>
          <thead>
            <tr><th>Hotel</th><th>City</th><th className="hidden md:table-cell">Destination</th><th>Category</th></tr>
          </thead>
          <tbody>
            {hotels.map((h) => (
              <tr key={String(h._id)} className="hover:bg-background/60">
                <td>
                  <Link href={`/master-data/hotels/${h._id}`} className="font-medium text-brand hover:underline">{h.name}</Link>
                  {h.stars ? <span className="ml-1.5 text-xs text-amber-600">{"★".repeat(Math.min(h.stars, 7))}</span> : null}
                  {!h.active && <span className="ml-2"><Badge>Inactive</Badge></span>}
                </td>
                <td>{cityName.get(String(h.cityId)) ?? "—"}</td>
                <td className="hidden text-muted md:table-cell">{destName.get(String(h.destinationId)) ?? "—"}</td>
                <td className="text-muted">{h.category}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
