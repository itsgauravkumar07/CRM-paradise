import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { dayString, fmtDay, fmtMoney } from "@/lib/master";
import { builderOptions, canEditItinerary, itineraryScope, toPayload } from "@/lib/itineraries";
import { isLocked, type ItineraryStatus } from "@/lib/itinerary-shape";
import { resolveQuoteStyle } from "@/lib/quote-styles";
import { getCompanySettings } from "@/lib/settings";
import { savedTotal, type QuotePrice } from "@/lib/pricing-types";
import { Itinerary } from "@/models/Itinerary";
import { ItineraryVersion } from "@/models/ItineraryVersion";
import { FollowUp } from "@/models/FollowUp";
import { Destination } from "@/models/Destination";
import { User } from "@/models/User";
import { Alert, PageHeader } from "@/components/ui";
import { ItineraryBuilder } from "../itinerary-builder";
import { DuplicateButton, FollowUpsPanel, OutcomePanel, VersionsPanel } from "../quote-panels";
import { OPS_CHECKS, opsChecksFor, opsState } from "@/lib/operations";
import { opsUsers } from "@/lib/operations-server";
import { OpsPanel } from "../../operations/ops-panel";
import { TripView } from "../../operations/trip-view";
import { buildQuoteView } from "@/lib/quote-view";
import { canSeeCosts } from "@/lib/rates";
import { supplierSuggestions, type PaymentType } from "@/lib/payments";
import { SupplierPayment } from "@/models/SupplierPayment";
import { ClientPayment } from "@/models/ClientPayment";
import { ClientPaymentsPanel } from "../../operations/client-payments-panel";
import { PaymentsPanel } from "../../operations/payments-panel";

export const metadata = { title: "Itinerary" };

export default async function ItineraryPage({ params, searchParams }: PageProps<"/itineraries/[id]">) {
  const me = await requirePermission("itineraries");
  const { id } = await params;
  const { created, copied, from, view, wanted: wanted_ } = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await dbConnect();
  const it = await Itinerary.findOne({ _id: id, ...itineraryScope(me) }).lean();
  if (!it) notFound();
  // Operations people get a card summary of a confirmed trip instead of the (locked) builder form; ?view=form shows the form.
  const tripMode = it.status === "confirmed" && can(me.role.permissions, "operations") && view !== "form";
  const [dest, options, author, versions, followUps, company] = await Promise.all([
    Destination.findById(it.destinationId).select("name").lean(),
    tripMode ? null : builderOptions(String(it.destinationId)),
    User.findById(it.createdBy).select("name").lean(),
    ItineraryVersion.find({ itineraryId: id }).sort({ n: -1 }).select("n total savedByName createdAt").lean(),
    FollowUp.find({ itineraryId: id }).sort({ done: 1, dueAt: 1, doneAt: -1 }).lean(),
    getCompanySettings(),
  ]);
  const status = it.status as ItineraryStatus;
  // Just created by the new-itinerary steps (?wanted = nights the salesperson chose there).
  const wantedN = Number(Array.isArray(wanted_) ? wanted_[0] : wanted_);
  const wanted = Number.isInteger(wantedN) && wantedN >= 0 ? wantedN : null;
  const nightsNow = it.days.filter((d) => d.overnightCityId).length;
  const endDay = new Date(it.startDate.getTime() + Math.max(0, it.days.length - 1) * 864e5);
  const canEdit = canEditItinerary(me, it.createdBy);
  const latest = versions[0]?.n;
  // Operations panel: confirmed trips, for everyone who can open the quote (editable with operations:edit).
  const showOps = status === "confirmed";
  const canOps = can(me.role.permissions, "operations", "edit");
  const [staff, opsBy] = showOps
    ? await Promise.all([
        canOps || it.ops?.assignedTo ? opsUsers() : [],
        it.ops?.updatedBy ? User.findById(it.ops.updatedBy).select("name").lean() : null,
      ])
    : [[], null];

  const opsPanel = showOps && (
    <OpsPanel
      id={id}
      needed={opsChecksFor(it).map((k) => ({ key: k, label: OPS_CHECKS.find((c) => c.key === k)!.label }))}
      checks={it.ops?.checks ?? []}
      notes={it.ops?.notes ?? ""}
      assignedTo={it.ops?.assignedTo ? String(it.ops.assignedTo) : ""}
      users={staff}
      meId={me.id}
      canEdit={canOps}
      state={opsState(it)}
      updated={it.ops?.updatedAt ? `Last updated ${fmtDateTime(it.ops.updatedAt)}${opsBy ? ` by ${opsBy.name}` : ""}` : ""}
    />
  );
  const back = (
    <Link href={from === "ops" ? "/operations" : "/itineraries"} className="text-muted hover:text-foreground">← {from === "ops" ? "Operations" : "Itineraries"}</Link>
  );

  if (tripMode) {
    const sale = savedTotal(it.pricing);
    const lines = (it.pricing as Partial<QuotePrice> | null)?.lines;
    // Client payments: every operations viewer (the sale value isn't a supplier cost).
    const canPayOps = can(me.role.permissions, "operations", "edit");
    const received = await ClientPayment.find({ itineraryId: id }).sort({ receivedOn: -1, createdAt: -1 }).lean();
    const advanceDue = received.filter((p) => p.type === "advance" && p.balanceDueOn).map((p) => dayString(p.balanceDueOn)).sort().pop() ?? "";
    const clientPanel = (
      <ClientPaymentsPanel
        itineraryId={id}
        clientName={it.client?.name ?? ""}
        total={sale}
        canAdd={canPayOps}
        dueBy={advanceDue || dayString(it.startDate)}
        dueFromAdvance={!!advanceDue}
        payments={received.map((p) => ({
          id: String(p._id), kind: "", payee: it.client?.name ?? "Client", amount: p.amount, paidOn: fmtDay(p.receivedOn), mode: p.mode,
          reference: p.reference ?? "", note: p.note ?? "", by: p.createdByName ?? "",
          type: p.type as PaymentType, balanceDueOn: p.type === "advance" && p.balanceDueOn ? fmtDay(p.balanceDueOn) : "", dueDay: "",
          canDelete: canPayOps && (can(me.role.permissions, "operations", "delete") || String(p.createdBy) === me.id),
          proof: p.proof?.id ? { id: String(p.proof.id), name: p.proof.name ?? "screenshot", type: p.proof.type ?? "" } : null,
        }))}
      />
    );
    const q = await buildQuoteView({ ...it, version: it.version });
    // Supplier payments: only for roles with supplier payment access ("full").
    let paymentsPanel = null;
    if (canSeeCosts(me)) {
      const paid = await SupplierPayment.find({ itineraryId: id }).sort({ paidOn: -1, createdAt: -1 }).lean();
      const canPay = can(me.role.permissions, "operations", "edit");
      const canDeleteAny = can(me.role.permissions, "operations", "delete");
      paymentsPanel = (
        <PaymentsPanel
          itineraryId={id}
          canAdd={canPay}
          sale={sale}
          suggestions={supplierSuggestions(q)}
          payments={paid.map((p) => ({
            id: String(p._id), kind: p.kind ?? "other", payee: p.payee, amount: p.amount, paidOn: fmtDay(p.paidOn), mode: p.mode,
            reference: p.reference ?? "", note: p.note ?? "", by: p.createdByName ?? "",
            canDelete: canPay && (canDeleteAny || String(p.createdBy) === me.id),
            type: (p.type ?? null) as PaymentType | null,
            balanceDueOn: p.type === "advance" && p.balanceDueOn ? fmtDay(p.balanceDueOn) : "",
            dueDay: p.type === "advance" && p.balanceDueOn ? dayString(p.balanceDueOn) : "",
            proof: p.proof?.id ? { id: String(p.proof.id), name: p.proof.name ?? "screenshot", type: p.proof.type ?? "" } : null,
          }))}
        />
      );
    }
    return (
      <div className="max-w-6xl">
        {back}
        <div className="mt-2">
          <PageHeader title={`${it.number} · ${it.client?.name ?? ""}`} subtitle={[dest?.name, it.title].filter(Boolean).join(" · ")} />
        </div>
        <div className="mb-5 grid gap-5 md:grid-cols-[3fr_2fr]">
          {opsPanel}
          <OutcomePanel id={id} status={status} outcomeAt={it.outcomeAt ? fmtDay(it.outcomeAt) : ""} lostReason={it.lostReason ?? ""} canEdit={canEdit} />
        </div>
        <TripView
          id={id}
          q={q}
          client={{ name: it.client?.name ?? "", phone: it.client?.phone ?? "", email: it.client?.email ?? "" }}
          rooms={it.rooms.map((r) => ({ adults: r.adults ?? 2, childrenWithBed: r.childrenWithBed ?? 0, childrenNoBed: r.childrenNoBed ?? 0 }))}
          soldBy={author?.name ?? ""}
          notes={it.notes ?? ""}
          payments={paymentsPanel}
          clientPayments={clientPanel}
          money={it.pricing ? {
            sale, perPerson: (it.pricing as Partial<QuotePrice>).perPerson ?? 0,
            // Lines typed in by sales (old quotes from the removed rate engine had a different line shape: not shown).
            lines: Array.isArray(lines) && lines.every((l) => typeof l?.label === "string" && typeof l?.amount === "number") ? lines : [],
            marginAmount: Number((it.pricing as Partial<QuotePrice>).marginAmount) || 0,
          } : null}
        />
      </div>
    );
  }

  return (
    <div className="max-w-5xl">
      {back}
      {status === "confirmed" && can(me.role.permissions, "operations") && (
        <Link href={`/itineraries/${id}`} className="ml-4 text-brand hover:underline">Trip summary</Link>
      )}
      <div className="mt-2">
        <PageHeader
          title={`${it.number} · ${it.client?.name ?? ""}`}
          subtitle={[dest?.name, it.title, author && `by ${author.name}`].filter(Boolean).join(" · ")}
          actions={can(me.role.permissions, "itineraries", "create") && <DuplicateButton id={id} />}
        />
      </div>
      {created && (
        <div className="mb-4">
          <Alert tone="success">
            {wanted === null ? (
              <>Itinerary {it.number} saved.</>
            ) : (
              <>
                Draft {it.number} saved. Check the days and hotels, type the price, then press Save quote.
                {wanted !== nightsNow && it.days.length > 0 && (
                  <> The package is {nightsNow}N / {it.days.length}D (you chose {wanted}N), so the trip now ends on {fmtDay(endDay)}. Change the start date or add / remove days if needed.</>
                )}
              </>
            )}
          </Alert>
        </div>
      )}
      {copied && <div className="mb-4"><Alert tone="success">Copy created as {it.number}. Change the client and dates, then save.</Alert></div>}

      <div className="mb-5 grid gap-5 md:grid-cols-2">
        <OutcomePanel id={id} status={status} outcomeAt={it.outcomeAt ? fmtDay(it.outcomeAt) : ""} lostReason={it.lostReason ?? ""} canEdit={canEdit} />
        <FollowUpsPanel
          itineraryId={id}
          canEdit={canEdit}
          items={followUps.map((f) => ({
            id: String(f._id), due: dayString(f.dueAt), dueLabel: fmtDay(f.dueAt), note: f.note ?? "", done: f.done,
            doneLabel: f.doneAt ? `Done ${fmtDateTime(f.doneAt)}` : "", result: f.result ?? "",
          }))}
        />
      </div>

      {opsPanel && <div className="mb-5">{opsPanel}</div>}

      <ItineraryBuilder
        destinationId={String(it.destinationId)}
        options={options!}
        readOnly={!canEdit || isLocked(status)}
        canShare={can(me.role.permissions, "itineraries", "export") && (me.role.flags.editOthers || String(it.createdBy) === me.id)}
        initial={toPayload(it, options!.dayPlans)}
        saved={{
          id, number: it.number, status,
          share: { enabled: !!it.shareEnabled, token: it.shareToken ?? null },
          pdfStyle: resolveQuoteStyle(it.pdfStyle, company.pdfStyle),
        }}
      />

      <div className="mt-5">
        <VersionsPanel
          id={id}
          canRestore={canEdit && !isLocked(status)}
          versions={versions.map((v) => ({
            n: v.n, savedOn: fmtDateTime(v.createdAt), by: v.savedByName ?? "", total: fmtMoney(v.total ?? 0, "INR"),
            // "Latest" only while the quote still matches it (a later draft save changes the quote).
            current: v.n === latest && status !== "draft",
          }))}
        />
      </div>
    </div>
  );
}
