import Link from "next/link";
import type { ReactNode } from "react";
import type { QuoteView } from "@/lib/quote-view";
import type { PriceItem } from "@/lib/pricing-types";
import { fmtDay, fmtMoney } from "@/lib/master";
import { Card, buttonClass, cx } from "@/components/ui";

const inr = (v: number) => fmtMoney(Math.round(v), "INR");

/** The client price and the price lines sales typed in (internal, never on the PDF). */
export type TripMoney = { sale: number; perPerson: number; lines: PriceItem[]; marginAmount: number };

/**
 * Read-only trip summary for operations: what to book, day by day, in cards (instead of the builder form).
 * Built from QuoteView (names resolved) plus internal details operations needs (contact, rooms, notes, price lines).
 */
export function TripView({ id, q, client, rooms, soldBy, notes, money, payments, clientPayments }: {
  id: string;
  q: QuoteView;
  client: { name: string; phone: string; email: string };
  rooms: { adults: number; childrenWithBed: number; childrenNoBed: number }[];
  soldBy: string;
  notes: string;
  money: TripMoney | null;
  /** Supplier payments panel (only for roles with supplier payment access). */
  payments?: ReactNode;
  /** Client payments panel (every operations viewer). */
  clientPayments?: ReactNode;
}) {
  const children = q.pax.children;
  return (
    <div className="space-y-5">
      {/* ---- Summary */}
      <Card className="grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Client">
          <p className="font-medium">{client.name}</p>
          {client.phone && <a href={`tel:${client.phone}`} className="block text-brand hover:underline">{client.phone}</a>}
          {client.email && <a href={`mailto:${client.email}`} className="block truncate text-brand hover:underline">{client.email}</a>}
        </Fact>
        <Fact label="Travel">
          <p className="font-medium">{fmtDay(q.startDate)} – {fmtDay(q.endDate)}</p>
          <p className="text-muted">{q.days.length} days · {q.nights} night{q.nights === 1 ? "" : "s"} · {q.destination}</p>
        </Fact>
        <Fact label="Travellers">
          <p className="font-medium">
            {q.pax.adults} adult{q.pax.adults === 1 ? "" : "s"}{children ? `, ${children} child${children === 1 ? "" : "ren"}` : ""}
          </p>
          <p className="text-muted">
            {rooms.length} room{rooms.length === 1 ? "" : "s"}
            {rooms.some((r) => r.adults >= 3 || r.childrenWithBed || r.childrenNoBed) && (
              <> · {rooms.map((r, i) => <span key={i} className="block text-xs">Room {i + 1}: {roomText(r)}</span>)}</>
            )}
          </p>
        </Fact>
        <Fact label="Trip">
          <p className="font-medium">{q.title || q.number}</p>
          <p className="text-muted">Sold by {soldBy || "—"}</p>
        </Fact>
      </Card>

      {clientPayments}
      {payments}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* ---- Day by day */}
        <div className="space-y-3 lg:col-span-2">
          <h2 className="font-semibold">Day by day</h2>
          {q.days.map((d) => (
            <Card key={d.n} className="overflow-hidden">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border bg-background/60 px-5 py-2.5">
                <span className="rounded bg-brand px-2 py-0.5 text-xs font-semibold text-white">Day {d.n}</span>
                <span className="text-xs text-muted">{fmtDay(d.date)}</span>
                <span className="font-medium">{d.title}</span>
                {d.route && <span className="ml-auto text-xs text-muted">{d.route}</span>}
              </div>
              <dl className="divide-y divide-border">
                <Row label="Stay">
                  {d.stay ? <><span className="font-medium">{d.stay.name}</span>{d.stay.detail && <span className="text-muted"> · {d.stay.detail}</span>}</> : <span className="text-muted">No overnight stay</span>}
                </Row>
                <Row label="Cab">{d.cab || <span className="text-muted">No cab</span>}</Row>
                {d.activities.length > 0 && <Row label="Activities"><List items={d.activities} /></Row>}
              </dl>
            </Card>
          ))}
        </div>

        {/* ---- To book */}
        <div className="space-y-5">
          <Side title="Hotels to book">
            {q.stays.length === 0 ? <Muted>No hotel nights.</Muted> : (
              <ul className="divide-y divide-border">
                {q.stays.map((s, i) => (
                  <li key={i} className="px-5 py-2.5">
                    <p className="font-medium">{s.hotel}</p>
                    <p className="text-xs text-muted">{s.city} · {s.nights} night{s.nights === 1 ? "" : "s"}{s.detail && ` · ${s.detail}`}</p>
                  </li>
                ))}
              </ul>
            )}
          </Side>

          <Side title="Transport">
            {q.cabs.length === 0 ? <Muted>No cab.</Muted> : (
              <ul className="divide-y divide-border">
                {q.cabs.map((c, i) => (
                  <li key={i} className="px-5 py-2.5">
                    <p className="font-medium">{c.count > 1 ? `${c.count} × ` : ""}{c.name}</p>
                    <p className="text-xs text-muted">
                      {c.seats} seats{c.ac ? " · AC" : ""} · {c.days} day{c.days === 1 ? "" : "s"} (day {c.dayNumbers.join(", ")})
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Side>

          {q.addOns.length > 0 && (
            <Side title="Add-ons">
              <div className="px-5 py-3"><List items={q.addOns} /></div>
            </Side>
          )}

          {money && (
            <Side title="Money">
              <dl className="divide-y divide-border">
                <Amount label="Client pays" value={inr(money.sale)} strong />
                {(money.lines.length > 1 || money.marginAmount > 0) && money.lines.map((l) => <Amount key={l.key} label={l.label} value={inr(l.amount)} sub />)}
                {money.marginAmount > 0 && <Amount label="Margin" value={inr(money.marginAmount)} sub />}
                {money.perPerson > 0 && <Amount label="Per person" value={inr(money.perPerson)} />}
              </dl>
            </Side>
          )}

          {notes && (
            <Side title="Notes from sales">
              <p className="whitespace-pre-line px-5 py-3">{notes}</p>
            </Side>
          )}

          <div className="flex flex-wrap gap-2">
            <Link href={`/print/itinerary/${id}`} className={buttonClass("secondary")}>Client PDF</Link>
            <Link href={`/itineraries/${id}?view=form`} className={buttonClass("ghost")}>Full quote details</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function roomText(r: { adults: number; childrenWithBed: number; childrenNoBed: number }) {
  const parts = [`${r.adults} adult${r.adults === 1 ? "" : "s"}`];
  if (r.childrenWithBed) parts.push(`${r.childrenWithBed} child with bed`);
  if (r.childrenNoBed) parts.push(`${r.childrenNoBed} child no bed`);
  return parts.join(", ");
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs uppercase tracking-wide text-muted">{label}</p>
      {children}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_1fr] gap-3 px-5 py-2.5">
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="space-y-0.5">
      {items.map((x, i) => <li key={i} className="flex gap-2"><span className="text-muted">•</span>{x}</li>)}
    </ul>
  );
}

function Side({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <h2 className="border-b border-border px-5 py-3 font-semibold">{title}</h2>
      {children}
    </Card>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return <p className="px-5 py-3 text-muted">{children}</p>;
}

function Amount({ label, value, strong, sub }: { label: string; value: string; strong?: boolean; sub?: boolean }) {
  return (
    <div className={cx("flex items-center justify-between gap-3 px-5 py-2", sub && "py-1.5 pl-8 text-xs text-muted")}>
      <dt>{label}</dt>
      <dd className={cx("tabular-nums", strong && "text-base font-semibold")}>{value}</dd>
    </div>
  );
}

