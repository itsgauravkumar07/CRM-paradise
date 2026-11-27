import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { escapeRegex, str } from "@/lib/format";
import { Destination } from "@/models/Destination";
import { City } from "@/models/City";
import { Hotel } from "@/models/Hotel";
import { Badge, Button, EmptyState, Input, PageHeader, Table, buttonClass } from "@/components/ui";
import { FilterSelect } from "@/components/filter-select";

export const metadata = { title: "Destinations" };

export default async function DestinationsPage({ searchParams }: PageProps<"/master-data/destinations">) {
  const me = await requirePermission("masterData");
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const type = str(sp.type);
  const status = str(sp.status) || "active";

  await dbConnect();
  const filter: Record<string, unknown> = {};
  if (q) filter.name = new RegExp(escapeRegex(q), "i");
  if (type === "domestic" || type === "international") filter.type = type;
  if (status === "active") filter.active = true;
  if (status === "inactive") filter.active = false;

  const [dests, cityCounts, hotelCounts] = await Promise.all([
    Destination.find(filter).sort({ type: 1, name: 1 }).lean(),
    City.aggregate<{ _id: unknown; n: number }>([{ $group: { _id: "$destinationId", n: { $sum: 1 } } }]),
    Hotel.aggregate<{ _id: unknown; n: number }>([{ $match: { active: true } }, { $group: { _id: "$destinationId", n: { $sum: 1 } } }]),
  ]);
  const cities = new Map(cityCounts.map((c) => [String(c._id), c.n]));
  const hotels = new Map(hotelCounts.map((c) => [String(c._id), c.n]));

  return (
    <>
      <PageHeader
        title="Destinations"
        subtitle={`${dests.length} destination${dests.length === 1 ? "" : "s"}`}
        actions={can(me.role.permissions, "masterData", "create") && (
          <Link href="/master-data/destinations/new" className={buttonClass()}>Add destination</Link>
        )}
      />
      <form key={[q, type, status].join("|")} className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Search destinations" className="w-full sm:w-64" />
        <FilterSelect name="type" defaultValue={type} className="w-auto">
          <option value="">Domestic + International</option>
          <option value="domestic">Domestic</option>
          <option value="international">International</option>
        </FilterSelect>
        <FilterSelect name="status" defaultValue={status} className="w-auto">
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </FilterSelect>
        <Button variant="secondary">Filter</Button>
        {(q || type || status !== "active") && <Link href="/master-data/destinations" className={buttonClass("ghost")}>Clear</Link>}
      </form>

      {dests.length === 0 ? (
        <EmptyState title="No destinations found">Run <code>npm run seed:destinations</code> to load the list from the website, or add one.</EmptyState>
      ) : (
        <Table>
          <thead>
            <tr><th>Destination</th><th>Type</th><th className="hidden sm:table-cell">Country</th><th>Currency</th><th>Cities</th><th>Hotels</th></tr>
          </thead>
          <tbody>
            {dests.map((d) => (
              <tr key={String(d._id)} className="hover:bg-background/60">
                <td>
                  <Link href={`/master-data/destinations/${d._id}`} className="font-medium text-brand hover:underline">{d.name}</Link>
                  {!d.active && <span className="ml-2"><Badge>Inactive</Badge></span>}
                </td>
                <td>{d.type === "domestic" ? <Badge tone="teal">Domestic</Badge> : <Badge tone="amber">International</Badge>}</td>
                <td className="hidden text-muted sm:table-cell">{d.country}</td>
                <td className="text-muted">{d.currency}</td>
                <td>{cities.get(String(d._id)) ?? 0}</td>
                <td>{hotels.get(String(d._id)) ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
