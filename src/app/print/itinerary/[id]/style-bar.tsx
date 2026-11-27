"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setPdfStyle } from "@/app/(app)/itineraries/actions";
import { QUOTE_STYLES, QUOTE_STYLE_KEYS, type QuoteStyleKey } from "@/lib/quote-styles";
import { Button, cx } from "@/components/ui";

/**
 * Style chips on the print page: clicking one previews it (?style=…); "Use this style" saves it on the quote so the
 * client's share link and later PDFs use it too.
 */
export function StyleBar({ id, showing, saved, version, canSave }: {
  id: string; showing: QuoteStyleKey; saved: QuoteStyleKey; version: string; canSave: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const href = (k: QuoteStyleKey) => `/print/itinerary/${id}?${new URLSearchParams({ ...(version && { v: version }), style: k })}`;
  return (
    <div className="mx-auto mb-4 max-w-[210mm] px-4 print:hidden">
      <p className="mb-1.5 text-xs font-medium text-muted">PDF style</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {QUOTE_STYLE_KEYS.map((k) => {
          const st = QUOTE_STYLES[k];
          return (
            <Link
              key={k}
              href={href(k)}
              title={st.description}
              className={cx(
                "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
                k === showing ? "border-foreground bg-surface font-medium" : "border-border text-muted hover:text-foreground",
              )}
            >
              <span className="size-2.5 rounded-full" style={{ background: st.accent }} />
              {st.label}
              {k === saved && <span className="text-[10px] text-brand">(saved)</span>}
            </Link>
          );
        })}
        {canSave && showing !== saved && (
          <Button
            type="button"
            className="ml-1 h-7 text-xs"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setErr("");
                const r = await setPdfStyle(id, showing);
                if (r.error) return setErr(r.error);
                router.refresh();
              })
            }
          >
            {pending ? "Saving…" : `Use ${QUOTE_STYLES[showing].label} for this quote`}
          </Button>
        )}
      </div>
      <p className="mt-1 text-xs text-muted">{QUOTE_STYLES[showing].description}{showing !== saved && " This is a preview: the client's link uses the saved style."}</p>
      {err && <p role="alert" className="mt-1 text-xs text-red-700">{err}</p>}
    </div>
  );
}
