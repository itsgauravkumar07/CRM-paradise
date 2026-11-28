import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { itineraryScope } from "@/lib/itineraries";
import { buildQuoteView } from "@/lib/quote-view";
import { getCompanySettings } from "@/lib/settings";
import { isQuoteStyle, resolveQuoteStyle } from "@/lib/quote-styles";
import { Itinerary } from "@/models/Itinerary";
import { ItineraryVersion } from "@/models/ItineraryVersion";
import { QuoteDocument } from "@/components/quote-document";
import { PrintButton } from "@/components/print-button";
import { buttonClass, cx } from "@/components/ui";
import { savedTotal } from "@/lib/pricing-types";
import { StyleBar } from "./style-bar";

export const metadata = { title: "Quote PDF", robots: { index: false, follow: false } };

/**
 * Internal print view of a saved quote (outside the app shell so it prints cleanly).
 * ?v=N prints version N exactly as it was sent; ?style=… previews another PDF style.
 */
export default async function PrintItineraryPage({ params, searchParams }: PageProps<"/print/itinerary/[id]">) {
  const me = await requirePermission("itineraries");
  const { id } = await params;
  const { v, style } = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await dbConnect();
  const [it, company] = await Promise.all([Itinerary.findOne({ _id: id, ...itineraryScope(me) }).lean(), getCompanySettings()]);
  if (!it) notFound();
  const savedStyle = resolveQuoteStyle(it.pdfStyle, company.pdfStyle);
  const preview = isQuoteStyle(style) ? style : null;

  let note = "";
  let q;
  const version = typeof v === "string" ? v : "";
  // The current quote prints only when it is complete and saved as a quote (versions are always sent quotes).
  if (!version) {
    const noHotel = it.days.filter((d) => d.overnightCityId && !(d.stay?.hotelId || d.stay?.hotelName?.trim())).length;
    const missing = [
      it.status === "draft" && "it is still a draft (press Save quote)",
      !it.client?.name?.trim() && "the client name is missing",
      !it.days.length && "it has no days",
      noHotel > 0 && `${noHotel} night${noHotel === 1 ? " has" : "s have"} no hotel`,
      !(savedTotal(it.pricing) > 0) && "there is no price",
    ].filter((x): x is string => !!x);
    if (missing.length)
      return (
        <div className="mx-auto max-w-lg px-4 py-16 text-center">
          <h1 className="text-xl font-semibold">The PDF for {it.number} isn&apos;t ready yet</h1>
          <p className="mt-2 text-muted">Finish the itinerary first: {missing.join(", ")}.</p>
          <Link href={`/itineraries/${id}`} className={cx(buttonClass("primary"), "mt-6")}>← Back to {it.number}</Link>
        </div>
      );
  }
  if (version) {
    const n = Number(version);
    const ver = Number.isInteger(n) ? await ItineraryVersion.findOne({ itineraryId: id, n }).lean() : null;
    if (!ver) notFound();
    q = await buildQuoteView(
      { ...(ver.data as Omit<Parameters<typeof buildQuoteView>[0], "number" | "destinationId">), number: it.number, destinationId: it.destinationId, version: n, pdfStyle: savedStyle },
      { style: preview },
    );
    note = `Version ${n}, as it was sent. `;
  } else {
    q = await buildQuoteView({ ...it, version: it.status === "draft" ? null : it.version }, { style: preview });
  }
  const canSave = can(me.role.permissions, "itineraries", "export") && (me.role.flags.editOthers || String(it.createdBy) === me.id);

  return (
    <div className="min-h-screen bg-background py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-3 flex max-w-[210mm] flex-wrap items-center gap-2 px-4 print:hidden">
        <Link href={`/itineraries/${id}`} className={buttonClass("ghost")}>← Back to {it.number}</Link>
        <span className="mr-auto text-xs text-muted">{note}In the print dialog choose &quot;Save as PDF&quot; and tick &quot;Background graphics&quot;.</span>
        <PrintButton />
      </div>
      <StyleBar id={id} showing={q.style} saved={savedStyle} version={version} canSave={canSave} />
      <QuoteDocument q={q} />
    </div>
  );
}
