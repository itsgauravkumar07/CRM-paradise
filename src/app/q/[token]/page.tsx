import { notFound } from "next/navigation";
import { dbConnect } from "@/lib/db";
import { buildQuoteView } from "@/lib/quote-view";
import { Itinerary } from "@/models/Itinerary";
import { SHAREABLE } from "@/lib/itinerary-shape";
import { QuoteDocument } from "@/components/quote-document";
import { PrintButton } from "@/components/print-button";

export const metadata = { title: "Your trip quote", robots: { index: false, follow: false } };

/**
 * PUBLIC page (no login): the client's view of a quote via its share link.
 * Only quoted / confirmed itineraries with sharing switched on; shows the QuoteView only (no costs).
 */
export default async function SharedQuotePage({ params }: PageProps<"/q/[token]">) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) notFound();
  await dbConnect();
  const it = await Itinerary.findOne({ shareToken: token, shareEnabled: true, status: { $in: [...SHAREABLE] } }).lean();
  if (!it) notFound();
  const q = await buildQuoteView(it);
  return (
    <div className="min-h-screen bg-background py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[210mm] justify-end px-4 print:hidden">
        <PrintButton label="Save as PDF" />
      </div>
      <QuoteDocument q={q} />
    </div>
  );
}
