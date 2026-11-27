import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { QUOTE_STYLES, QUOTE_STYLE_KEYS, isQuoteStyle } from "@/lib/quote-styles";
import { sampleQuoteView } from "@/lib/quote-sample";
import { QuoteDocument } from "@/components/quote-document";
import { buttonClass, cx } from "@/components/ui";

export const metadata = { title: "PDF style preview", robots: { index: false, follow: false } };

/** Only same-site paths are accepted for the "Back" link. */
const safeBack = (v: unknown) => (typeof v === "string" && v.startsWith("/") && !v.startsWith("//") ? v : "/itineraries");

/**
 * Preview of every PDF style on a made-up quote (?style=… picks one; ?back=… is where "Back" goes).
 * For anyone who quotes or manages company settings. Shows no real client or cost data.
 */
export default async function SampleQuotePage({ searchParams }: PageProps<"/print/sample">) {
  const me = await requireUser();
  if (!can(me.role.permissions, "itineraries", "view") && !can(me.role.permissions, "settings", "view")) redirect("/forbidden");
  const { style, back } = await searchParams;
  const q = await sampleQuoteView(isQuoteStyle(style) ? style : null);
  const backTo = safeBack(back);
  const href = (k: string) => `/print/sample?${new URLSearchParams({ style: k, back: backTo })}`;

  return (
    <div className="min-h-screen bg-background py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-3 flex max-w-[210mm] flex-wrap items-center gap-2 px-4 print:hidden">
        <Link href={backTo} className={buttonClass("ghost")}>← Back</Link>
        <span className="mr-auto text-xs text-muted">Sample quote with made-up data, to compare the PDF styles. Your logo, contact details and terms are real.</span>
      </div>
      <div className="mx-auto mb-4 max-w-[210mm] px-4 print:hidden">
        <p className="mb-1.5 text-xs font-medium text-muted">PDF style</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {QUOTE_STYLE_KEYS.map((k) => (
            <Link
              key={k}
              href={href(k)}
              title={QUOTE_STYLES[k].description}
              className={cx(
                "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
                k === q.style ? "border-foreground bg-surface font-medium" : "border-border text-muted hover:text-foreground",
              )}
            >
              <span className="size-2.5 rounded-full" style={{ background: QUOTE_STYLES[k].accent }} />
              {QUOTE_STYLES[k].label}
            </Link>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted">{QUOTE_STYLES[q.style].description}</p>
      </div>
      <QuoteDocument q={q} />
    </div>
  );
}
