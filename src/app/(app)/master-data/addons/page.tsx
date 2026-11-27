import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { escapeRegex, str } from "@/lib/format";
import { ADDON_KINDS } from "@/lib/master";
import { AddOn } from "@/models/AddOn";
import { Destination } from "@/models/Destination";
import { FilterSelect } from "@/components/filter-select";
import { Badge, Button, EmptyState, Input, PageHeader, Table, buttonClass } from "@/components/ui";

export const metadata = { title: "Add-ons & visa" };

export default async function AddOnsPage({ searchParams }: PageProps<"/master-data/addons">) {
  const me = await requirePermission("masterData");
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const destination = str(sp.destination);
  const kind = str(sp.kind);
  const status = str(sp.status) || "active";

  await dbConnect();
  const dests = await Destination.find({ active: true }).sort({ type: 1, name: 1 }).select("name").lean();
  const filter: Record<string, unknown> = {};
  if (q) filter.name = new RegExp(escapeRegex(q), "i");
  // A destination filter also shows add-ons offered for all destinations.
  if (mongoose.isValidObjectId(destination)) filter.destinationId = { $in: [destination, null] };
  if (ADDON_KINDS.some((k) => k.key === kind)) filter.kind = kind;
  if (status === "active") filter.active = true;
  if (status === "inactive") filter.active = false;

  const addOns = await AddOn.find(filter).sort({ kind: 1, name: 1 }).limit(500).lean();
  const destName = new Map(dests.map((d) => [String(d._id), d.name]));

  return (
    <>
      <PageHeader
        title="Add-ons & visa"
        subtitle="Visas, insurance, permits and guides added on top of a package"
        actions={can(me.role.permissions, "masterData", "create") && <Link href="/master-data/addons/new" className={buttonClass()}>Add add-on</Link>}
      />
      <form key={[q, destination, kind, status].join("|")} className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Search add-ons" className="w-full sm:w-56" />
        <FilterSelect name="destination" clears={["city"]} defaultValue={destination} className="w-auto">
          <option value="">All destinations</option>
          {dests.map((d) => <option key={String(d._id)} value={String(d._id)}>{d.name}</option>)}
        </FilterSelect>
        <FilterSelect name="kind" defaultValue={kind} className="w-auto">
          <option value="">All types</option>
          {ADDON_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
        </FilterSelect>
        <FilterSelect name="status" defaultValue={status} className="w-auto">
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </FilterSelect>
        <Button variant="secondary">Filter</Button>
        {(q || destination || kind || status !== "active") && <Link href="/master-data/addons" className={buttonClass("ghost")}>Clear</Link>}
      </form>

      {addOns.length === 0 ? (
        <EmptyState title="No add-ons found">Add visas, insurance and other extras offered on top of a package.</EmptyState>
      ) : (
        <Table>
          <thead>
            <tr><th>Add-on</th><th>Type</th><th>Destination</th></tr>
          </thead>
          <tbody>
            {addOns.map((a) => (
              <tr key={String(a._id)} className="hover:bg-background/60">
                <td>
                  <Link href={`/master-data/addons/${a._id}`} className="font-medium text-brand hover:underline">{a.name}</Link>
                  {!a.active && <span className="ml-2"><Badge>Inactive</Badge></span>}
                </td>
                <td>{ADDON_KINDS.find((k) => k.key === a.kind)?.label}</td>
                <td className="text-muted">{a.destinationId ? destName.get(String(a.destinationId)) ?? "—" : "All destinations"}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
