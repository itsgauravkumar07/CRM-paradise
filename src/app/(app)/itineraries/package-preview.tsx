"use client";
import { useEffect, useState } from "react";
import { Badge, Button, cx } from "@/components/ui";
import { MEAL_PLANS } from "@/lib/master";
import type { BuilderOptions } from "@/lib/itinerary-shape";

type Pkg = BuilderOptions["packages"][number];
const mealLabel = (m: string) => MEAL_PLANS.find((x) => x.key === m)?.label ?? m;
const CAB_TEXT = { none: "No cab", day: "Full-day cab", route: "Cab transfer" } as const;

/** Nights per city in order, e.g. "Srinagar 2N → Gulmarg 1N", and the "5N / 6D" label. */
function duration(pkg: Pkg, options: BuilderOptions, cityName: Map<string, string>) {
  const plans = new Map(options.dayPlans.map((d) => [d.id, d]));
  const stops: { cityId: string; n: number }[] = [];
  for (const d of pkg.days) {
    const city = plans.get(d.dayPlanId)?.overnightCityId;
    if (!city) continue;
    const last = stops[stops.length - 1];
    if (last?.cityId === city) last.n++;
    else stops.push({ cityId: city, n: 1 });
  }
  const nights = stops.reduce((s, x) => s + x.n, 0);
  return { label: `${nights}N / ${pkg.days.length}D`, route: stops.map((x) => `${cityName.get(x.cityId) ?? "?"} ${x.n}N`).join(" → ") };
}

/**
 * Read-only look at a package before using it: day by day (text, night city, hotel for the chosen tier, cab,
 * activities), inclusions / exclusions, and a "Use with <tier>" button. Built from the builder's options only
 * (no prices: those come from the rates when the quote is priced).
 */
export function PackagePreview({ pkg, options, initialTier, onUse, onClose, canUse }: {
  pkg: Pkg;
  options: BuilderOptions;
  initialTier: string;
  onUse: (tierKey: string) => void;
  onClose: () => void;
  canUse: boolean;
}) {
  const [tier, setTier] = useState(pkg.tiers.some((t) => t.key === initialTier) ? initialTier : pkg.tiers[0]?.key ?? "");
  const plans = new Map(options.dayPlans.map((d) => [d.id, d]));
  const hotels = new Map(options.hotels.map((h) => [h.id, h]));
  const cityName = new Map(options.cities.map((c) => [c.id, c.name]));
  const actName = new Map(options.activities.map((a) => [a.id, a.name]));
  const addOnName = new Map(options.addOns.map((a) => [a.id, a.name]));
  const dur = duration(pkg, options, cityName);
  const tierName = pkg.tiers.find((t) => t.key === tier)?.name;

  // Escape closes; the page behind doesn't scroll while the preview is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Package: ${pkg.name}`} className="w-full max-w-3xl rounded-lg border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-start gap-3 border-b border-border px-6 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">{pkg.name}</h2>
            <p className="text-sm text-muted">{dur.label}{dur.route ? ` · ${dur.route}` : ""}</p>
          </div>
          <Button type="button" variant="ghost" onClick={onClose} aria-label="Close">✕</Button>
        </div>

        <div className="space-y-6 px-6 py-5">
          {pkg.description && <p className="whitespace-pre-line text-sm">{pkg.description}</p>}

          {pkg.tiers.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted">Show hotels for</span>
              <span className="inline-flex overflow-hidden rounded-md border border-border" role="group" aria-label="Hotel tier">
                {pkg.tiers.map((t) => (
                  <button key={t.key} type="button" onClick={() => setTier(t.key)} className={cx("px-3 py-1 text-sm", t.key === tier ? "bg-brand text-white" : "hover:bg-background")}>
                    {t.name}
                  </button>
                ))}
              </span>
            </div>
          )}

          {/* Day by day */}
          <ol className="divide-y divide-border rounded-md border border-border">
            {pkg.days.map((d, i) => {
              const plan = plans.get(d.dayPlanId);
              const stay = d.stays.find((s) => s.tierKey === tier);
              const h = stay ? hotels.get(stay.hotelId) : undefined;
              const night = plan?.overnightCityId;
              return (
                <li key={i} className="flex gap-4 px-4 py-3">
                  <span className="w-14 shrink-0 font-semibold text-brand">Day {i + 1}</span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-medium">{plan?.title ?? <span className="text-red-700">Day plan removed</span>}</p>
                    {plan?.description && <p className="line-clamp-3 whitespace-pre-line text-sm text-muted">{plan.description}</p>}
                    <p className="text-sm">
                      {night ? (
                        <>
                          <span className="text-muted">Night in {cityName.get(night) ?? "?"}: </span>
                          {h ? (
                            <>
                              {h.name}{h.stars ? ` ${h.stars}★` : ""} <span className="text-muted">– {stay!.roomType}, {mealLabel(stay!.mealPlan)}</span>
                            </>
                          ) : (
                            <span className="text-amber-700">no hotel set for {tierName ?? "this tier"}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-muted">Departure day, no hotel</span>
                      )}
                    </p>
                    {plan && (
                      <p className="text-xs text-muted">
                        {CAB_TEXT[plan.cab]}
                        {plan.activityIds.length > 0 && <> · {plan.activityIds.map((a) => actName.get(a) ?? "?").join(", ")}</>}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          {(pkg.inclusions.length > 0 || pkg.exclusions.length > 0) && (
            <div className="grid gap-4 sm:grid-cols-2">
              {pkg.inclusions.length > 0 && (
                <div>
                  <p className="mb-1 font-medium">Inclusions</p>
                  <ul className="list-disc space-y-0.5 pl-5 text-sm">{pkg.inclusions.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
              )}
              {pkg.exclusions.length > 0 && (
                <div>
                  <p className="mb-1 font-medium">Exclusions</p>
                  <ul className="list-disc space-y-0.5 pl-5 text-sm">{pkg.exclusions.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
              )}
            </div>
          )}

          {pkg.addOnIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">Offered with this package:</span>
              {pkg.addOnIds.map((a) => <Badge key={a}>{addOnName.get(a) ?? "?"}</Badge>)}
            </div>
          )}
          <p className="text-xs text-muted">The price is worked out from today&apos;s rates once you use the package.</p>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-6 py-4">
          <Button type="button" variant="secondary" onClick={onClose}>Close</Button>
          {canUse && (
            <Button type="button" onClick={() => onUse(tier)}>
              Use this package{tierName ? ` (${tierName})` : ""}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
