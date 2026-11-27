import Link from "next/link";
import type { ReactNode } from "react";
import type { CurrentUser } from "@/lib/auth";
import { addDays, fmtDay, fmtMoney, todayUTC } from "@/lib/master";
import { monthStartIST } from "@/lib/format";
import { OPS_STATE_LABEL, OPS_STATE_TONE, opsChecksFor, opsState, tripEnd, tripPhase } from "@/lib/operations";
import { Itinerary } from "@/models/Itinerary";
import { User } from "@/models/User";
import { SupplierPayment } from "@/models/SupplierPayment";
import { ClientPayment } from "@/models/ClientPayment";
import { payeeKey } from "@/lib/payments";
import { savedTotal } from "@/lib/pricing-types";
import { Badge, Card, cx } from "@/components/ui";

const inr = (v: number) => fmtMoney(Math.round(v), "INR");

/** Money section periods. "" = trips still to run (upcoming + on trip); the others by confirmation date. */
const PERIODS = [
  { key: "", label: "Upcoming and on trip" },
  { key: "month", label: "Confirmed this month" },
  { key: "90", label: "Last 90 days" },
  { key: "fy", label: "This financial year" },
] as const;

/** 1 April of the current Indian financial year, as a UTC instant at IST midnight. */
function fyStartIST() {
  const ist = new Date(Date.now() + 330 * 60000);
  const y = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return new Date(Date.UTC(y, 3, 1) - 330 * 60000);
}

/** Dashboard for the operations team: confirmed trips that need booking, departures, trips on the road, money. */
export async function OpsDashboard({ me, period: rawPeriod }: { me: CurrentUser; period: string }) {
  const today = todayUTC();
  const period = PERIODS.some((p) => p.key === rawPeriod) ? rawPeriod : "";
  const level = me.role.flags.pricingVisibility; // only "full" roles see supplier payments
  // Trips are at most 30 days long, so anything that started 31+ days ago has ended.
  const rows = await Itinerary.find({ status: "confirmed", startDate: { $gte: addDays(today, -31) } })
    .sort({ startDate: 1 })
    .limit(500)
    .select("number title client startDate outcomeAt days.stay days.cab days.activityIds days.customActivities addOnIds createdBy ops pricing.rounded")
    .lean();
  const trips = rows
    .map((t) => ({ t, phase: tripPhase(t.startDate, t.days.length, today), state: opsState(t), inDays: Math.round((t.startDate.getTime() - today.getTime()) / 86400000) }))
    .filter((x) => x.phase !== "completed");

  const fresh = trips.filter((x) => x.state === "new");
  const week = trips.filter((x) => x.phase === "upcoming" && x.inDays <= 7);
  const notReady = trips.filter((x) => x.phase === "upcoming" && x.inDays <= 14 && x.state !== "ready");
  const onTrip = trips.filter((x) => x.phase === "travelling");
  const mine = trips.filter((x) => String(x.t.ops?.assignedTo ?? "") === me.id);
  const recent = [...trips].sort((a, b) => (b.t.outcomeAt?.getTime() ?? 0) - (a.t.outcomeAt?.getTime() ?? 0)).slice(0, 6);

  // ---- Money: totals overall and per salesperson
  const since = period === "month" ? monthStartIST() : period === "90" ? addDays(today, -90) : period === "fy" ? fyStartIST() : null;
  const moneyRows: { _id: unknown; createdBy: unknown; pricing?: unknown }[] = since
    ? await Itinerary.find({ status: "confirmed", outcomeAt: { $gte: since } }).select("createdBy pricing.rounded").lean()
    : trips.map((x) => x.t);
  // Supplier payments only for roles with supplier payment access (full).
  const showPaid = level === "full";
  const paidByTrip = new Map(
    showPaid && moneyRows.length
      ? (await SupplierPayment.aggregate<{ _id: unknown; paid: number }>([
          { $match: { itineraryId: { $in: moneyRows.map((r) => r._id) } } },
          { $group: { _id: "$itineraryId", paid: { $sum: "$amount" } } },
        ])).map((x) => [String(x._id), x.paid])
      : [],
  );
  const balancesDue = showPaid ? await supplierBalancesDue(today) : [];
  const clientDue = await clientBalancesDue(today);
  const receivedByTrip = new Map(
    moneyRows.length
      ? (await ClientPayment.aggregate<{ _id: unknown; got: number }>([
          { $match: { itineraryId: { $in: moneyRows.map((r) => r._id) } } },
          { $group: { _id: "$itineraryId", got: { $sum: "$amount" } } },
        ])).map((x) => [String(x._id), x.got])
      : [],
  );
  const blank = () => ({ trips: 0, sale: 0, paid: 0, received: 0, owed: 0 });
  const total = blank();
  const perSeller = new Map<string, ReturnType<typeof blank>>();
  for (const r of moneyRows) {
    const value = savedTotal(r.pricing);
    const k = String(r.createdBy);
    const row = perSeller.get(k) ?? blank();
    const paid = paidByTrip.get(String(r._id)) ?? 0;
    const got = receivedByTrip.get(String(r._id)) ?? 0;
    for (const x of [row, total]) {
      x.received += got;
      x.owed += Math.max(value - got, 0);
      x.paid += paid;
      x.trips++;
      x.sale += value;
    }
    perSeller.set(k, row);
  }
  const sellers = [...perSeller].sort((a, b) => b[1].sale - a[1].sale);

  const ids = new Set<string>(perSeller.keys());
  for (const { t } of [...fresh, ...recent]) ids.add(String(t.createdBy));
  for (const { t } of trips) if (t.ops?.assignedTo) ids.add(String(t.ops.assignedTo));
  const names = new Map((await User.find({ _id: { $in: [...ids] } }).select("name").lean()).map((u) => [String(u._id), u.name]));
  const sale = (t: (typeof rows)[number]) => <span className="text-right text-sm tabular-nums">{inr(savedTotal(t.pricing))}</span>;
  const progress = (t: (typeof rows)[number]) => {
    const needed = opsChecksFor(t);
    return `${needed.filter((c) => t.ops?.checks?.includes(c)).length} of ${needed.length} booked`;
  };
  const link = (t: (typeof rows)[number]) => (
    <>
      <Link href={`/itineraries/${t._id}?from=ops`} className="font-medium text-brand hover:underline">{t.number}</Link>
      <span className="text-muted"> · {t.client?.name}</span>
    </>
  );

  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="New confirmations" value={fresh.length} sub="Not taken by anyone yet" tone={fresh.length ? "amber" : undefined} href="/operations?state=new" />
        <Tile label="Starting in 7 days" value={week.length} sub={`${week.filter((x) => x.state !== "ready").length} not ready`} href="/operations?when=week" />
        <Tile label="On trip now" value={onTrip.length} sub="Travelling today" tone="green" href="/operations?when=travelling" />
        <Tile label="Handled by me" value={mine.length} sub={`${mine.filter((x) => x.state !== "ready").length} still to book`} href="/operations?who=me" />
      </div>

      <Card className="mt-5">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
          <h2 className="mr-auto font-semibold">Money</h2>
          <div className="flex flex-wrap rounded-md border border-border bg-surface p-0.5 text-xs">
            {PERIODS.map((p) => (
              <Link
                key={p.key}
                href={p.key ? `/?view=ops&period=${p.key}` : "/?view=ops"}
                className={cx("rounded px-2.5 py-1", period === p.key ? "bg-brand-soft font-medium text-brand" : "text-muted")}
              >
                {p.label}
              </Link>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 border-b border-border px-5 py-4 sm:grid-cols-4">
          <Figure label="Confirmed trips" value={String(total.trips)} />
          <Figure label="Sale value" value={inr(total.sale)} />
          <Figure label="Received from clients" value={inr(total.received)} />
          <Figure label="Due from clients" value={inr(total.owed)} tone={total.owed > 1 ? "amber" : undefined} />
          {showPaid && <Figure label="Paid to suppliers" value={inr(total.paid)} />}
          {showPaid && <Figure label="Sale minus paid" value={inr(total.sale - total.paid)} sub="what is left after supplier payments so far" />}
        </div>
        {sellers.length === 0 ? (
          <Empty>No confirmed trips in this period.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-5 py-2 font-medium">Sold by</th>
                  <th className="px-3 py-2 text-right font-medium">Trips</th>
                  <th className="px-3 py-2 text-right font-medium">Sale value</th>
                  <th className="px-3 py-2 text-right font-medium">Received</th>
                  {showPaid && <th className="px-5 py-2 text-right font-medium">Paid to suppliers</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sellers.map(([id, x]) => (
                  <MoneyRow key={id} name={names.get(id) ?? "—"} x={x} showPaid={showPaid} />
                ))}
              </tbody>
              {sellers.length > 1 && (
                <tfoot className="border-t border-border font-semibold">
                  <MoneyRow name="Total" x={total} showPaid={showPaid} />
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel
          title="Client balances due"
          note={clientDue.some((b) => b.overdue) ? `${clientDue.filter((b) => b.overdue).length} overdue` : "Next 14 days"}
          noteTone={clientDue.some((b) => b.overdue) ? "red" : undefined}
        >
          {clientDue.length === 0 ? (
            <Empty>No client balances due in the next 14 days.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {clientDue.slice(0, 10).map((b) => (
                <li key={b.tripId} className="flex items-center gap-3 px-5 py-2.5">
                  <span className={cx("w-24 shrink-0 text-xs", b.overdue ? "font-medium text-red-700" : b.inDays <= 3 ? "text-amber-700" : "text-muted")}>
                    {b.overdue ? `${fmtDay(b.dueOn).slice(0, 6)} (late)` : b.inDays === 0 ? "Today" : fmtDay(b.dueOn).slice(0, 6)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{b.client}</span>
                    <span className="block text-xs text-muted">
                      <Link href={`/itineraries/${b.tripId}?from=ops`} className="text-brand hover:underline">{b.number}</Link>
                      {b.phone && <> · <a href={`tel:${b.phone}`} className="hover:underline">{b.phone}</a></>}
                      {" · "}{b.received > 0 ? `${inr(b.received)} received` : "nothing received"}{b.fromAdvance ? "" : " · due before travel"}
                    </span>
                  </span>
                  <span className="text-right text-sm font-medium tabular-nums">{inr(b.left)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {showPaid && (
          <Panel
            title="Supplier balances due"
            note={balancesDue.some((b) => b.overdue) ? `${balancesDue.filter((b) => b.overdue).length} overdue` : "Next 14 days"}
            noteTone={balancesDue.some((b) => b.overdue) ? "red" : undefined}
          >
            {balancesDue.length === 0 ? (
              <Empty>No supplier balances due in the next 14 days.</Empty>
            ) : (
              <ul className="divide-y divide-border">
                {balancesDue.slice(0, 10).map((b) => (
                  <li key={`${b.tripId}|${b.key}`} className="flex items-center gap-3 px-5 py-2.5">
                    <span className={cx("w-24 shrink-0 text-xs", b.overdue ? "font-medium text-red-700" : b.inDays <= 3 ? "text-amber-700" : "text-muted")}>
                      {b.overdue ? `${fmtDay(b.dueOn).slice(0, 6)} (late)` : b.inDays === 0 ? "Today" : fmtDay(b.dueOn).slice(0, 6)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{b.payee}</span>
                      <span className="block text-xs text-muted">
                        <Link href={`/itineraries/${b.tripId}?from=ops`} className="text-brand hover:underline">{b.number}</Link> · {b.client}
                      </span>
                    </span>
                    <span className="text-right text-xs text-muted">advance<span className="block text-sm text-foreground tabular-nums">{inr(b.advance)}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
        <Panel title="Newly confirmed" note="Needs someone to take it">
          {fresh.length === 0 ? (
            <Empty>Every confirmed trip has someone on it.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {fresh.slice(0, 8).map(({ t, inDays }) => (
                <li key={String(t._id)} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="min-w-0 flex-1">
                    {link(t)}
                    <span className="block text-xs text-muted">
                      Sold by {names.get(String(t.createdBy)) ?? "—"}{t.outcomeAt && ` · confirmed ${fmtDay(t.outcomeAt)}`}
                    </span>
                  </span>
                  {sale(t)}
                  <Starts start={t.startDate} inDays={inDays} urgent />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Departing soon, not ready" note="Next 14 days" noteTone={notReady.some((x) => x.inDays <= 3) ? "red" : undefined}>
          {notReady.length === 0 ? (
            <Empty>Everything departing in the next 14 days is booked.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {notReady.slice(0, 8).map(({ t, inDays, state }) => (
                <li key={String(t._id)} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="min-w-0 flex-1">
                    {link(t)}
                    <span className="block text-xs text-muted">
                      {inr(savedTotal(t.pricing))} · {progress(t)} · {t.ops?.assignedTo ? names.get(String(t.ops.assignedTo)) ?? "—" : <span className="text-amber-700">not taken</span>}
                    </span>
                  </span>
                  <Badge tone={OPS_STATE_TONE[state]}>{OPS_STATE_LABEL[state]}</Badge>
                  <Starts start={t.startDate} inDays={inDays} urgent />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="On trip now" note={<Link href="/operations?when=travelling" className="text-brand hover:underline">All</Link>}>
          {onTrip.length === 0 ? (
            <Empty>Nobody is travelling today.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {onTrip.slice(0, 8).map(({ t }) => (
                <li key={String(t._id)} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="min-w-0 flex-1">
                    {link(t)}
                    <span className="block text-xs text-muted">{t.client?.phone || t.title}</span>
                  </span>
                  <span className="text-right text-xs">
                    <span className="block font-medium text-emerald-700">
                      Day {Math.round((today.getTime() - t.startDate.getTime()) / 86400000) + 1} of {t.days.length}
                    </span>
                    <span className="text-muted">ends {fmtDay(tripEnd(t.startDate, t.days.length))}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Recently confirmed" note={<Link href="/operations" className="text-brand hover:underline">All trips</Link>}>
          {recent.length === 0 ? (
            <Empty>No confirmed trips yet. They show up here when sales marks a quote as confirmed.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {recent.map(({ t, state }) => (
                <li key={String(t._id)} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="min-w-0 flex-1">
                    {link(t)}
                    <span className="block text-xs text-muted">Travel {fmtDay(t.startDate)} · sold by {names.get(String(t.createdBy)) ?? "—"}</span>
                  </span>
                  {sale(t)}
                  <Badge tone={OPS_STATE_TONE[state]}>{OPS_STATE_LABEL[state]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

/**
 * Confirmed trips whose client still owes more than ₹1 and whose balance is due (latest advance's "balance due by",
 * else the travel date) within 14 days or overdue. Trips that started up to 90 days ago are still checked.
 */
async function clientBalancesDue(today: Date) {
  const trips = await Itinerary.find({ status: "confirmed", startDate: { $gte: addDays(today, -90) } })
    .select("number client startDate pricing.rounded").limit(1000).lean();
  if (!trips.length) return [];
  const pays = await ClientPayment.find({ itineraryId: { $in: trips.map((t) => t._id) } }).select("itineraryId amount type balanceDueOn").lean();
  const got = new Map<string, number>();
  const advDue = new Map<string, Date>();
  for (const p of pays) {
    const k = String(p.itineraryId);
    got.set(k, (got.get(k) ?? 0) + p.amount);
    if (p.type === "advance" && p.balanceDueOn && (!advDue.get(k) || p.balanceDueOn > advDue.get(k)!)) advDue.set(k, p.balanceDueOn);
  }
  const limit = addDays(today, 14).getTime();
  return trips
    .flatMap((t) => {
      const k = String(t._id);
      const received = got.get(k) ?? 0;
      const left = Math.round((savedTotal(t.pricing) - received) * 100) / 100;
      const dueOn = advDue.get(k) ?? t.startDate;
      if (left <= 1 || dueOn.getTime() > limit) return [];
      const inDays = Math.round((dueOn.getTime() - today.getTime()) / 86400000);
      return [{ tripId: k, number: t.number, client: t.client?.name ?? "", phone: t.client?.phone ?? "", received, left, dueOn, inDays, overdue: inDays < 0, fromAdvance: advDue.has(k) }];
    })
    .sort((a, b) => a.dueOn.getTime() - b.dueOn.getTime());
}

/**
 * Suppliers paid an advance with a "balance due by" date that is overdue or within 14 days, on confirmed trips, while
 * that advance is still the latest payment to the supplier (a later balance / full payment settles it). Supplier
 * bills aren't known, so the advance amount is shown, not what is left. Overdue ones are looked up to 90 days back.
 */
async function supplierBalancesDue(today: Date) {
  const advances = await SupplierPayment.find({ type: "advance", balanceDueOn: { $gte: addDays(today, -90), $lte: addDays(today, 14) } })
    .select("itineraryId payee amount balanceDueOn paidOn createdAt").lean();
  if (!advances.length) return [];
  const tripIds = [...new Set(advances.map((a) => String(a.itineraryId)))];
  const [trips, all] = await Promise.all([
    Itinerary.find({ _id: { $in: tripIds }, status: "confirmed" }).select("number client").lean(),
    SupplierPayment.find({ itineraryId: { $in: tripIds } }).select("itineraryId payee paidOn createdAt").lean(),
  ]);
  const trip = new Map(trips.map((t) => [String(t._id), t]));
  // Latest payment per trip + supplier (by paid date, then entry time).
  const at = (p: { paidOn: Date; createdAt?: Date | null }) => `${p.paidOn.toISOString()}|${p.createdAt?.toISOString() ?? ""}`;
  const latest = new Map<string, string>();
  for (const p of all) {
    const k = `${p.itineraryId}|${payeeKey(p.payee)}`;
    if (at(p) > (latest.get(k) ?? "")) latest.set(k, at(p));
  }
  return advances
    .flatMap((a) => {
      const t = trip.get(String(a.itineraryId));
      if (!t || !a.balanceDueOn || latest.get(`${a.itineraryId}|${payeeKey(a.payee)}`) !== at(a)) return [];
      const inDays = Math.round((a.balanceDueOn.getTime() - today.getTime()) / 86400000);
      return [{
        tripId: String(a.itineraryId), key: String(a._id), payee: a.payee, dueOn: a.balanceDueOn, number: t.number,
        client: t.client?.name ?? "", advance: a.amount, inDays, overdue: inDays < 0,
      }];
    })
    .sort((a, b) => a.dueOn.getTime() - b.dueOn.getTime());
}

function Figure({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "amber" }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className={cx("mt-0.5 text-xl font-semibold tabular-nums", tone === "amber" && "text-amber-700")}>{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}

function MoneyRow({ name, x, showPaid }: {
  name: string; x: { trips: number; sale: number; paid: number; received: number }; showPaid: boolean;
}) {
  return (
    <tr>
      <td className="px-5 py-2">{name}</td>
      <td className="px-3 py-2 text-right tabular-nums">{x.trips}</td>
      <td className="px-3 py-2 text-right tabular-nums">{inr(x.sale)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{inr(x.received)}</td>
      {showPaid && <td className="px-5 py-2 text-right tabular-nums">{inr(x.paid)}</td>}
    </tr>
  );
}

function Starts({ start, inDays, urgent }: { start: Date; inDays: number; urgent?: boolean }) {
  return (
    <span className="text-right text-xs">
      <span className="block font-medium">{fmtDay(start)}</span>
      <span className={cx(urgent && inDays <= 3 ? "font-medium text-red-700" : urgent && inDays <= 7 ? "text-amber-700" : "text-muted")}>
        {inDays === 0 ? "Today" : inDays === 1 ? "Tomorrow" : `in ${inDays} days`}
      </span>
    </span>
  );
}

function Tile({ label, value, sub, href, tone }: { label: string; value: number; sub: string; href: string; tone?: "green" | "amber" }) {
  return (
    <Link href={href}>
      <Card className="h-full p-5 transition-colors hover:border-brand">
        <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
        <p className={cx("mt-1 text-2xl font-semibold tabular-nums", tone === "green" && "text-emerald-700", tone === "amber" && "text-amber-700")}>{value}</p>
        <p className="mt-1 text-xs text-muted">{sub}</p>
      </Card>
    </Link>
  );
}

function Panel({ title, note, noteTone, children }: { title: string; note?: ReactNode; noteTone?: "red"; children: ReactNode }) {
  return (
    <Card>
      <div className="flex items-center gap-2 border-b border-border px-5 py-3">
        <h2 className="mr-auto font-semibold">{title}</h2>
        {note && <span className={cx("text-xs", noteTone === "red" ? "font-medium text-red-700" : "text-muted")}>{note}</span>}
      </div>
      {children}
    </Card>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-6 text-center text-muted">{children}</p>;
}
