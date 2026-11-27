import Link from "next/link";
import mongoose from "mongoose";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { monthStartIST, str } from "@/lib/format";
import { addDays, dayString, fmtDay, parseDay, todayUTC } from "@/lib/master";
import { getCompanySettings } from "@/lib/settings";
import { STATUS_LABEL, STATUS_TONE, type ItineraryStatus } from "@/lib/itinerary-shape";
import { Itinerary } from "@/models/Itinerary";
import { FollowUp } from "@/models/FollowUp";
import { User } from "@/models/User";
import { Badge, Card, PageHeader, buttonClass, cx } from "@/components/ui";
import { QuickDoneButton } from "./itineraries/quote-panels";
import { OPS_STATE_LABEL, OPS_STATE_TONE, opsState } from "@/lib/operations";
import { OpsDashboard } from "./operations/ops-dashboard";

export const metadata = { title: "Dashboard" };


export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const me = await requireUser();
  const perms = me.role.permissions;
  const sp = await searchParams;
  const seesQuotes = can(perms, "itineraries") && can(perms, "dashboard");
  const seesOps = can(perms, "operations") && can(perms, "dashboard");
  // People who also sell (Admin, Manager) switch between the two; an operations-only role sees operations.
  const sells = seesQuotes && can(perms, "itineraries", "create");
  const opsView = seesOps && (!sells || str(sp.view) === "ops");
  const everyone = me.role.flags.editOthers && str(sp.who) === "all";
  await dbConnect();

  const viewSwitch = seesOps && sells && (
    <div className="flex rounded-md border border-border bg-surface p-0.5">
      <Link href="/" className={cx("rounded px-3 py-1.5", !opsView ? "bg-brand-soft font-medium text-brand" : "text-muted")}>Sales</Link>
      <Link href="/?view=ops" className={cx("rounded px-3 py-1.5", opsView ? "bg-brand-soft font-medium text-brand" : "text-muted")}>Operations</Link>
    </div>
  );

  if (opsView)
    return (
      <>
        <PageHeader
          title={`Welcome, ${me.name.split(" ")[0]}`}
          subtitle="Operations: confirmed trips"
          actions={<>{viewSwitch}<Link href="/operations" className={buttonClass()}>All trips</Link></>}
        />
        <OpsDashboard me={me} period={str(sp.period)} />
      </>
    );

  const header = (
    <PageHeader
      title={`Welcome, ${me.name.split(" ")[0]}`}
      subtitle={seesQuotes ? (everyone ? "Everyone's quotes" : "Your quotes") : `Signed in as ${me.role.name}`}
      actions={
        seesQuotes && (
          <>
            {viewSwitch}
            {me.role.flags.editOthers && (
              <div className="flex rounded-md border border-border bg-surface p-0.5">
                <Link href="/" className={cx("rounded px-3 py-1.5", !everyone ? "bg-brand-soft font-medium text-brand" : "text-muted")}>Mine</Link>
                <Link href="/?who=all" className={cx("rounded px-3 py-1.5", everyone ? "bg-brand-soft font-medium text-brand" : "text-muted")}>Everyone</Link>
              </div>
            )}
            {can(perms, "itineraries", "create") && <Link href="/itineraries/new" className={buttonClass()}>New itinerary</Link>}
          </>
        )
      }
    />
  );

  if (!seesQuotes)
    return (
      <>
        {header}
        <Card className="p-5 text-muted">Use the menu on the left to get started.</Card>
      </>
    );

  // ---------------------------------------------------------------- data
  const myId = new mongoose.Types.ObjectId(me.id); // aggregate $match does not cast strings
  const scope: Record<string, unknown> = everyone ? {} : { createdBy: myId };
  const ownerScope: Record<string, unknown> = everyone ? {} : { ownerId: myId };
  const today = todayUTC();
  const monthStart = monthStartIST();
  const since90 = addDays(today, -90);

  const [byStatus, createdThisMonth, monthOutcomes, decided, followUps, waiting, travelling, recent, company] = await Promise.all([
    Itinerary.aggregate<{ _id: string; n: number }>([
      { $match: { ...scope, status: { $in: ["draft", "quoted"] } } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
    Itinerary.countDocuments({ ...scope, createdAt: { $gte: monthStart } }),
    Itinerary.aggregate<{ _id: string; n: number }>([
      { $match: { ...scope, status: { $in: ["confirmed", "lost"] }, outcomeAt: { $gte: monthStart } } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
    Itinerary.aggregate<{ _id: string; n: number }>([
      { $match: { ...scope, status: { $in: ["confirmed", "lost"] }, outcomeAt: { $gte: since90 } } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
    FollowUp.find({ ...ownerScope, done: false, dueAt: { $lte: addDays(today, 7) } }).sort({ dueAt: 1 }).limit(20).lean(),
    Itinerary.find({ ...scope, status: "quoted" }).sort({ pricedAt: 1 }).limit(8).select("number client pricedAt startDate").lean(),
    Itinerary.find({ ...scope, status: "confirmed", startDate: { $gte: today, $lte: addDays(today, 30) } })
      .sort({ startDate: 1 }).limit(8).select("number client title startDate days addOnIds items ops").lean(),
    Itinerary.find(scope).sort({ updatedAt: -1 }).limit(6).select("number client status updatedAt").lean(),
    getCompanySettings(),
  ]);

  const quoteIds = [...new Set(followUps.map((f) => String(f.itineraryId)))];
  const [fuQuotes, owners, openFollowUps] = await Promise.all([
    Itinerary.find({ _id: { $in: quoteIds } }).select("number client").lean(),
    everyone ? User.find({ _id: { $in: [...new Set(followUps.map((f) => String(f.ownerId)))] } }).select("name").lean() : [],
    FollowUp.distinct("itineraryId", { done: false, itineraryId: { $in: waiting.map((w) => w._id) } }),
  ]);
  const fuQuote = new Map(fuQuotes.map((q) => [String(q._id), q]));
  const ownerName = new Map(owners.map((u) => [String(u._id), u.name]));
  const hasFollowUp = new Set(openFollowUps.map(String));

  const st = (k: string) => byStatus.find((x) => x._id === k);
  const won = monthOutcomes.find((x) => x._id === "confirmed");
  const lostN = monthOutcomes.find((x) => x._id === "lost")?.n ?? 0;
  const wonN90 = decided.find((x) => x._id === "confirmed")?.n ?? 0;
  const decidedN90 = decided.reduce((t, x) => t + x.n, 0);
  const todayStr = dayString(today);
  const overdue = followUps.filter((f) => dayString(f.dueAt) < todayStr).length;
  const dueToday = followUps.filter((f) => dayString(f.dueAt) === todayStr).length;
  const validity = company.quoteValidityDays;
  const monthName = new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "Asia/Kolkata" }).format(new Date());

  return (
    <>
      {header}

      {/* ---- Numbers */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {/* No money on the sales dashboard (decided 2026-11-21): amounts live on the operations dashboard. */}
        <Tile label="Open quotes" value={String(st("quoted")?.n ?? 0)} sub={`Sent to clients · ${st("draft")?.n ?? 0} draft${st("draft")?.n === 1 ? "" : "s"}`} href="/itineraries?status=open" />
        <Tile label={`Confirmed in ${monthName}`} value={String(won?.n ?? 0)} sub="Booked by the client" tone="green" href="/itineraries?status=confirmed" />
        <Tile
          label="Win rate (90 days)"
          value={decidedN90 ? `${Math.round((wonN90 / decidedN90) * 100)}%` : "—"}
          sub={decidedN90 ? `${wonN90} confirmed of ${decidedN90} decided` : "No quotes confirmed or lost yet"}
        />
        <Tile label={`New in ${monthName}`} value={String(createdThisMonth)} sub={`${lostN} lost this month`} href="/itineraries" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {/* ---- Follow-ups */}
        <Panel
          title="Follow-ups"
          note={overdue || dueToday ? `${overdue ? `${overdue} overdue` : ""}${overdue && dueToday ? " · " : ""}${dueToday ? `${dueToday} today` : ""}` : "Next 7 days"}
          noteTone={overdue ? "red" : dueToday ? "amber" : undefined}
        >
          {followUps.length === 0 ? (
            <Empty>Nothing due this week. Add follow-ups from a quote&apos;s page.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {followUps.map((f) => {
                const d = dayString(f.dueAt);
                const q = fuQuote.get(String(f.itineraryId));
                return (
                  <li key={String(f._id)} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5">
                    <span className={cx("w-20 text-xs font-medium", d < todayStr ? "text-red-700" : d === todayStr ? "text-amber-700" : "text-muted")}>
                      {d < todayStr ? `${fmtDay(f.dueAt).slice(0, 6)} (late)` : d === todayStr ? "Today" : fmtDay(f.dueAt).slice(0, 6)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <Link href={`/itineraries/${f.itineraryId}`} className="font-medium text-brand hover:underline">{q?.number}</Link>
                      <span className="text-muted"> · {q?.client?.name}</span>
                      <span className="block truncate">{f.note}</span>
                      {everyone && <span className="block text-xs text-muted">{ownerName.get(String(f.ownerId))}</span>}
                    </span>
                    {(me.role.flags.editOthers || String(f.ownerId) === me.id) && can(perms, "itineraries", "edit") && <QuickDoneButton id={String(f._id)} />}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* ---- Waiting on the client */}
        <Panel title="Waiting on the client" note="Quoted, oldest first">
          {waiting.length === 0 ? (
            <Empty>No open quotes.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {waiting.map((w) => {
                // Same "valid until" day as the PDF: priced day + validity days.
                const left = w.pricedAt && validity > 0 ? Math.round((parseDay(dayString(addDays(w.pricedAt, validity)))!.getTime() - today.getTime()) / 86400000) : null;
                return (
                  <li key={String(w._id)} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5">
                    <span className="min-w-0 flex-1">
                      <Link href={`/itineraries/${w._id}`} className="font-medium text-brand hover:underline">{w.number}</Link>
                      <span className="text-muted"> · {w.client?.name}</span>
                      <span className="block text-xs text-muted">
                        Travel {fmtDay(w.startDate)}
                        {!hasFollowUp.has(String(w._id)) && <span className="text-amber-700"> · no follow-up planned</span>}
                      </span>
                    </span>
                    <span className="text-right">
                      {left !== null && (
                        <span className={cx("block text-xs", left < 0 ? "text-red-700" : left <= 2 ? "text-amber-700" : "text-muted")}>
                          {left < 0 ? `Expired ${-left} day${left === -1 ? "" : "s"} ago` : left === 0 ? "Expires today" : `Valid ${left} more day${left === 1 ? "" : "s"}`}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* ---- Travelling soon */}
        <Panel title="Travelling soon" note="Confirmed, next 30 days">
          {travelling.length === 0 ? (
            <Empty>No confirmed trips in the next 30 days.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {travelling.map((t) => {
                const inDays = Math.round((t.startDate.getTime() - today.getTime()) / 86400000);
                return (
                  <li key={String(t._id)} className="flex items-center gap-3 px-5 py-2.5">
                    <span className="min-w-0 flex-1">
                      <Link href={`/itineraries/${t._id}`} className="font-medium text-brand hover:underline">{t.number}</Link>
                      <span className="text-muted"> · {t.client?.name}</span>
                      <span className="block text-xs text-muted">{t.title || `${t.days.length} days`}</span>
                    </span>
                    {(() => {
                      const os = opsState(t);
                      return <span title="Operations progress"><Badge tone={OPS_STATE_TONE[os]}>{os === "ready" ? "Booked" : OPS_STATE_LABEL[os]}</Badge></span>;
                    })()}
                    <span className="text-right text-xs">
                      <span className="block font-medium">{fmtDay(t.startDate)}</span>
                      <span className="text-muted">{inDays === 0 ? "Today" : inDays === 1 ? "Tomorrow" : `in ${inDays} days`}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* ---- Recently changed */}
        <Panel title="Recently updated" note={<Link href="/itineraries" className="text-brand hover:underline">All itineraries</Link>}>
          {recent.length === 0 ? (
            <Empty>No itineraries yet. <Link href="/itineraries/new" className="text-brand hover:underline">Build the first one</Link>.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {recent.map((r) => (
                <li key={String(r._id)} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="min-w-0 flex-1">
                    <Link href={`/itineraries/${r._id}`} className="font-medium text-brand hover:underline">{r.number}</Link>
                    <span className="text-muted"> · {r.client?.name}</span>
                  </span>
                  <Badge tone={STATUS_TONE[r.status as ItineraryStatus]}>{STATUS_LABEL[r.status as ItineraryStatus]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function Tile({ label, value, sub, href, tone }: { label: string; value: string; sub: string; href?: string; tone?: "green" }) {
  const body = (
    <Card className={cx("h-full p-5", href && "transition-colors hover:border-brand")}>
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className={cx("mt-1 text-2xl font-semibold tabular-nums", tone === "green" && "text-emerald-700")}>{value}</p>
      <p className="mt-1 text-xs text-muted">{sub}</p>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function Panel({ title, note, noteTone, children }: { title: string; note?: ReactNode; noteTone?: "red" | "amber"; children: ReactNode }) {
  return (
    <Card>
      <div className="flex items-center gap-2 border-b border-border px-5 py-3">
        <h2 className="mr-auto font-semibold">{title}</h2>
        {note && <span className={cx("text-xs", noteTone === "red" ? "font-medium text-red-700" : noteTone === "amber" ? "font-medium text-amber-700" : "text-muted")}>{note}</span>}
      </div>
      {children}
    </Card>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-6 text-center text-muted">{children}</p>;
}
