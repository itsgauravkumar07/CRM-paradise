import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { escapeRegex, str } from "@/lib/format";
import { fmtDay, fmtMoney, todayUTC } from "@/lib/master";
import { itineraryScope } from "@/lib/itineraries";
import { ITINERARY_STATUSES, STATUS_LABEL, STATUS_TONE, type ItineraryStatus } from "@/lib/itinerary-shape";
import { Itinerary } from "@/models/Itinerary";
import { Destination } from "@/models/Destination";
import { User } from "@/models/User";
import { FollowUp } from "@/models/FollowUp";
import { FilterSelect } from "@/components/filter-select";
import { Badge, Button, EmptyState, Input, PageHeader, Table, buttonClass } from "@/components/ui";

export const metadata = { title: "Itineraries" };

export default async function ItinerariesPage({ searchParams }: PageProps<"/itineraries">) {
  const me = await requirePermission("itineraries");
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const destination = str(sp.destination);
  const status = str(sp.status);

  await dbConnect();
  const filter: Record<string, unknown> = { ...itineraryScope(me) };
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    // In $and: the scope may hold its own $or (operations users also see confirmed trips).
    filter.$and = [{ $or: [{ number: rx }, { "client.name": rx }, { "client.phone": rx }, { title: rx }] }];
  }
  if (mongoose.isValidObjectId(destination)) filter.destinationId = destination;
  if ((ITINERARY_STATUSES as readonly string[]).includes(status)) filter.status = status;
  else if (status === "open") filter.status = { $in: ["draft", "quoted"] };

  const [items, dests] = await Promise.all([
    Itinerary.find(filter).sort({ updatedAt: -1 }).limit(200).select("number title client destinationId startDate status pricing.rounded pricing.pax createdBy updatedAt").lean(),
    Destination.find({ active: true }).sort({ type: 1, name: 1 }).select("name").lean(),
  ]);
  const users = me.role.flags.editOthers
    ? new Map((await User.find({ _id: { $in: [...new Set(items.map((i) => String(i.createdBy)))] } }).select("name").lean()).map((u) => [String(u._id), u.name]))
    : null;
  const destName = new Map(dests.map((d) => [String(d._id), d.name]));
  // Next open follow-up per quote
  const nextFollowUp = new Map(
    (
      await FollowUp.aggregate<{ _id: unknown; dueAt: Date }>([
        { $match: { done: false, itineraryId: { $in: items.map((i) => i._id) } } },
        { $group: { _id: "$itineraryId", dueAt: { $min: "$dueAt" } } },
      ])
    ).map((f) => [String(f._id), f.dueAt]),
  );
  const today = todayUTC().getTime();

  return (
    <>
      <PageHeader
        title="Itineraries"
        subtitle={me.role.flags.editOthers ? "All quotes" : "Your quotes"}
        actions={can(me.role.permissions, "itineraries", "create") && <Link href="/itineraries/new" className={buttonClass()}>New itinerary</Link>}
      />
      <form key={[q, destination, status].join("|")} className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Quote no., client or phone" className="w-full sm:w-64" />
        <FilterSelect name="destination" defaultValue={destination} className="w-auto">
          <option value="">All destinations</option>
          {dests.map((d) => <option key={String(d._id)} value={String(d._id)}>{d.name}</option>)}
        </FilterSelect>
        <FilterSelect name="status" defaultValue={status} className="w-auto">
          <option value="">Any status</option>
          <option value="open">Open (draft or quoted)</option>
          {ITINERARY_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </FilterSelect>
        <Button variant="secondary">Filter</Button>
        {(q || destination || status) && <Link href="/itineraries" className={buttonClass("ghost")}>Clear</Link>}
      </form>

      {items.length === 0 ? (
        <EmptyState title="No itineraries yet">Start a new itinerary from a package, then price and save it.</EmptyState>
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Quote</th><th>Client</th><th className="hidden md:table-cell">Destination</th><th>Travel</th><th className="text-right">Price</th><th>Status</th><th className="hidden sm:table-cell">Follow-up</th>
              {users && <th className="hidden lg:table-cell">By</th>}
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              const pr = it.pricing as { rounded?: number; pax?: { total: number } } | null;
              return (
                <tr key={String(it._id)} className="hover:bg-background/60">
                  <td>
                    <Link href={`/itineraries/${it._id}`} className="font-medium text-brand hover:underline">{it.number}</Link>
                    {it.title && <span className="block text-xs text-muted">{it.title}</span>}
                  </td>
                  <td>{it.client?.name}{it.client?.phone && <span className="block text-xs text-muted">{it.client.phone}</span>}</td>
                  <td className="hidden text-muted md:table-cell">{destName.get(String(it.destinationId)) ?? "—"}</td>
                  <td className="whitespace-nowrap">{fmtDay(it.startDate)}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">
                    {pr?.rounded ? fmtMoney(pr.rounded, "INR") : "—"}
                    {pr?.pax && <span className="block text-xs text-muted">{pr.pax.total} pax</span>}
                  </td>
                  <td><Badge tone={STATUS_TONE[it.status as ItineraryStatus]}>{STATUS_LABEL[it.status as ItineraryStatus]}</Badge></td>
                  <td className="hidden whitespace-nowrap sm:table-cell">
                    {(() => {
                      const f = nextFollowUp.get(String(it._id));
                      if (!f) return <span className="text-muted">—</span>;
                      const t = f.getTime();
                      return <span className={t < today ? "font-medium text-red-700" : t === today ? "font-medium text-amber-700" : ""}>{t === today ? "Today" : fmtDay(f)}</span>;
                    })()}
                  </td>
                  {users && <td className="hidden text-muted lg:table-cell">{users.get(String(it.createdBy)) ?? "—"}</td>}
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </>
  );
}
