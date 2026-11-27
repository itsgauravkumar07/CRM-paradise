import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { escapeRegex, str } from "@/lib/format";
import { addDays, fmtDay, fmtMoney, todayUTC } from "@/lib/master";
import { OPS_STATE_LABEL, OPS_STATE_TONE, opsChecksFor, opsState, tripEnd, tripPhase, type OpsState, type TripPhase } from "@/lib/operations";
import { Itinerary } from "@/models/Itinerary";
import { Destination } from "@/models/Destination";
import { User } from "@/models/User";
import { SupplierPayment } from "@/models/SupplierPayment";
import { ClientPayment } from "@/models/ClientPayment";
import { canSeeCosts } from "@/lib/rates";
import { paymentStatus } from "@/lib/payments";
import { savedTotal } from "@/lib/pricing-types";
import { FilterSelect } from "@/components/filter-select";
import { Badge, Button, EmptyState, Input, PageHeader, Table, buttonClass, cx } from "@/components/ui";

export const metadata = { title: "Operations" };

const WHEN = [
  { key: "", label: "Upcoming and on trip" },
  { key: "travelling", label: "On trip now" },
  { key: "week", label: "Starting in 7 days" },
  { key: "past", label: "Completed" },
  { key: "all", label: "All confirmed" },
] as const;

/** Every confirmed trip (from any salesperson), for the operations team. */
export default async function OperationsPage({ searchParams }: PageProps<"/operations">) {
  const me = await requirePermission("operations");
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const when = str(sp.when);
  const state = str(sp.state);
  const who = str(sp.who);
  const destination = str(sp.destination);
  const today = todayUTC();

  await dbConnect();
  const filter: Record<string, unknown> = { status: "confirmed" };
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ number: rx }, { "client.name": rx }, { "client.phone": rx }, { title: rx }];
  }
  if (mongoose.isValidObjectId(destination)) filter.destinationId = destination;
  // Trips are at most 30 days long: anything that started 31+ days ago has ended.
  if (when !== "all" && when !== "past") filter.startDate = { $gte: addDays(today, -31) };
  if (who === "me") filter["ops.assignedTo"] = new mongoose.Types.ObjectId(me.id);
  if (who === "none") filter["ops.assignedTo"] = null;

  const [rows, dests] = await Promise.all([
    Itinerary.find(filter)
      .sort({ startDate: when === "past" ? -1 : 1 })
      .limit(500)
      .select("number title client destinationId startDate days.stay days.cab days.activityIds days.customActivities addOnIds rooms pricing.pax pricing.rounded createdBy ops")
      .lean(),
    Destination.find({ active: true }).sort({ type: 1, name: 1 }).select("name").lean(),
  ]);

  const trips = rows
    .map((t) => ({ t, phase: tripPhase(t.startDate, t.days.length, today), state: opsState(t) }))
    .filter(({ t, phase, state: s }) => {
      if (state && s !== state) return false;
      if (when === "travelling") return phase === "travelling";
      if (when === "week") return phase === "upcoming" && t.startDate.getTime() <= addDays(today, 7).getTime();
      if (when === "past") return phase === "completed";
      if (when === "all") return true;
      return phase !== "completed";
    });

  const userIds = new Set<string>();
  for (const { t } of trips) {
    userIds.add(String(t.createdBy));
    if (t.ops?.assignedTo) userIds.add(String(t.ops.assignedTo));
  }
  // Supplier payments per trip (only for roles with supplier payment access).
  const seesPayments = canSeeCosts(me);
  const paidByTrip = new Map(
    seesPayments && trips.length
      ? (await SupplierPayment.aggregate<{ _id: unknown; paid: number }>([
          { $match: { itineraryId: { $in: trips.map((x) => x.t._id) } } },
          { $group: { _id: "$itineraryId", paid: { $sum: "$amount" } } },
        ])).map((x) => [String(x._id), x.paid])
      : [],
  );
  const receivedByTrip = new Map(
    trips.length
      ? (await ClientPayment.aggregate<{ _id: unknown; got: number }>([
          { $match: { itineraryId: { $in: trips.map((x) => x.t._id) } } },
          { $group: { _id: "$itineraryId", got: { $sum: "$amount" } } },
        ])).map((x) => [String(x._id), x.got])
      : [],
  );
  const names = new Map((await User.find({ _id: { $in: [...userIds] } }).select("name").lean()).map((u) => [String(u._id), u.name]));
  const destName = new Map(dests.map((d) => [String(d._id), d.name]));
  const filtered = !!(q || when || state || who || destination);

  return (
    <>
      <PageHeader title="Operations" subtitle="Confirmed trips: book hotels, cabs and activities, then send the vouchers" />
      <form key={[q, when, state, who, destination].join("|")} className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Quote no., client or phone" className="w-full sm:w-56" />
        <FilterSelect name="when" defaultValue={when} className="w-auto">
          {WHEN.map((w) => <option key={w.key} value={w.key}>{w.label}</option>)}
        </FilterSelect>
        <FilterSelect name="state" defaultValue={state} className="w-auto">
          <option value="">Any progress</option>
          {(Object.keys(OPS_STATE_LABEL) as OpsState[]).map((s) => <option key={s} value={s}>{OPS_STATE_LABEL[s]}</option>)}
        </FilterSelect>
        <FilterSelect name="who" defaultValue={who} className="w-auto">
          <option value="">Anyone</option>
          <option value="me">Handled by me</option>
          <option value="none">Not taken yet</option>
        </FilterSelect>
        <FilterSelect name="destination" defaultValue={destination} className="w-auto">
          <option value="">All destinations</option>
          {dests.map((d) => <option key={String(d._id)} value={String(d._id)}>{d.name}</option>)}
        </FilterSelect>
        <Button variant="secondary">Filter</Button>
        {filtered && <Link href="/operations" className={buttonClass("ghost")}>Clear</Link>}
      </form>

      {trips.length === 0 ? (
        <EmptyState title={filtered ? "No trips match" : "No confirmed trips"}>
          {filtered ? "Try another filter." : "When a salesperson marks a quote as confirmed, it shows up here."}
        </EmptyState>
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Trip</th><th>Client</th><th className="hidden md:table-cell">Destination</th><th>Travel</th>
              <th className="hidden sm:table-cell">Bookings</th><th>Progress</th>
              <th className="hidden md:table-cell">Client</th>
              {seesPayments && <th className="hidden md:table-cell">Paid to suppliers</th>}<th className="hidden lg:table-cell">Handled by</th>
              <th className="hidden xl:table-cell">Sold by</th>
            </tr>
          </thead>
          <tbody>
            {trips.map(({ t, phase, state: s }) => {
              const needed = opsChecksFor(t);
              const done = needed.filter((c) => t.ops?.checks?.includes(c)).length;
              const pax = (t.pricing as { pax?: { total: number } } | null)?.pax?.total;
              return (
                <tr key={String(t._id)} className="hover:bg-background/60">
                  <td>
                    <Link href={`/itineraries/${t._id}?from=ops`} className="font-medium text-brand hover:underline">{t.number}</Link>
                    {t.title && <span className="block text-xs text-muted">{t.title}</span>}
                  </td>
                  <td>
                    {t.client?.name}
                    <span className="block text-xs text-muted">{[t.client?.phone, pax && `${pax} pax`].filter(Boolean).join(" · ")}</span>
                  </td>
                  <td className="hidden text-muted md:table-cell">{destName.get(String(t.destinationId)) ?? "—"}</td>
                  <td className="whitespace-nowrap">
                    {fmtDay(t.startDate)} – {fmtDay(tripEnd(t.startDate, t.days.length))}
                    <When phase={phase} start={t.startDate} today={today} days={t.days.length} ready={s === "ready"} />
                  </td>
                  <td className="hidden tabular-nums sm:table-cell">{done} of {needed.length}</td>
                  <td><Badge tone={OPS_STATE_TONE[s]}>{OPS_STATE_LABEL[s]}</Badge></td>
                  {(() => {
                    const cs = paymentStatus(savedTotal(t.pricing), receivedByTrip.get(String(t._id)) ?? 0);
                    return (
                      <td className="hidden md:table-cell">
                        <Badge tone={cs === "paid" ? "green" : cs === "part" ? "teal" : cs === "over" ? "red" : "amber"}>
                          {cs === "paid" ? "Paid" : cs === "part" ? "Advance" : cs === "over" ? "Overpaid" : "Unpaid"}
                        </Badge>
                      </td>
                    );
                  })()}
                  {seesPayments && (
                    <td className="hidden tabular-nums md:table-cell">
                      {paidByTrip.get(String(t._id)) ? fmtMoney(Math.round(paidByTrip.get(String(t._id))!), "INR") : <span className="text-muted">Nothing yet</span>}
                    </td>
                  )}
                  <td className="hidden lg:table-cell">{t.ops?.assignedTo ? names.get(String(t.ops.assignedTo)) ?? "—" : <span className="text-amber-700">Not taken</span>}</td>
                  <td className="hidden text-muted xl:table-cell">{names.get(String(t.createdBy)) ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </>
  );
}

/** "in 3 days" / "On trip: day 2 of 6" / "Completed"; red when a trip starts within 3 days and is not ready. */
function When({ phase, start, today, days, ready }: { phase: TripPhase; start: Date; today: Date; days: number; ready: boolean }) {
  if (phase === "completed") return <span className="block text-xs text-muted">Completed</span>;
  if (phase === "travelling") {
    const day = Math.round((today.getTime() - start.getTime()) / 86400000) + 1;
    return <span className="block text-xs font-medium text-emerald-700">On trip: day {day} of {days}</span>;
  }
  const n = Math.round((start.getTime() - today.getTime()) / 86400000);
  return (
    <span className={cx("block text-xs", !ready && n <= 3 ? "font-medium text-red-700" : !ready && n <= 7 ? "text-amber-700" : "text-muted")}>
      {n === 1 ? "Tomorrow" : `in ${n} days`}
    </span>
  );
}
